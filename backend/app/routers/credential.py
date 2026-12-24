from fastapi import APIRouter, Depends, Path, Query, HTTPException, Response
from sqlalchemy.orm import Session
from sqlalchemy import select, update, func
from sqlalchemy.exc import IntegrityError
from typing import Annotated, cast

from app.core.deps import get_current_user, get_db
from app.db.models.credentials import Credential
from app.db.models.user import User
from app.schemas.credentials import CredentialCreate, CredentialUpdate, CredentialOut, RevealOut, MAX_INT32
from app.schemas.vault import EncryptedWrite

from app.services.encrypted_items import owned, write, require_vault

router = APIRouter(prefix="/credentials", tags=["credentials"])

def get_vault_user(user: Annotated[User, Depends(get_current_user)]) -> User:
    require_vault(user)
    return user

Database = Annotated[Session, Depends(get_db)]
VaultUser = Annotated[User, Depends(get_vault_user)]
CredentialId = Annotated[int, Path(gt=0, le=MAX_INT32)]

def get_own_credential(credential_id: CredentialId, db: Database, user: VaultUser) -> Credential:
    return cast(Credential, owned(db, user, "credentials", credential_id))

OwnedCredential = Annotated[Credential, Depends(get_own_credential)]

def find_by_crypto_id(db: Session, user_id: int, crypto_id: str) -> Credential | None:
    return db.scalar(select(Credential).where(Credential.crypto_id == crypto_id, Credential.user_id == user_id))

def commit_metadata_change(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="The credential changed. Reload and try again.") from None

@router.post("/create", response_model=CredentialOut, status_code=201)
def create_new_credentials(body: CredentialCreate, response: Response, db: Database, user: VaultUser) -> Credential:
    if body.owner_id != user.id:
        raise HTTPException(status_code=403, detail="Account changed; unlock this account again.")

    existing = find_by_crypto_id(db, user.id, body.crypto_id)

    data = EncryptedWrite(
        owner_id = body.owner_id,
        crypto_id = body.crypto_id,
        payload = body.payload,
        encryption_version = body.encryption_version,
        project_id = body.project_id
    )

    credential = cast(Credential, write(db, user, "credentials", data))
    if existing is not None:
        response.status_code = 200
    return credential

@router.get("/", response_model=list[CredentialOut])
def get_all_credentials(
    db: Database,
    user: VaultUser,
    project_id: Annotated[int | None, Query(gt=0, le=MAX_INT32)] = None,
    free: bool = False,
    limit: Annotated[int, Query(ge=1, le=50)] = 20,
    offset: Annotated[int, Query(ge=0)] = 0
) -> list[Credential]:
    
    if project_id is not None and free:
        raise HTTPException(status_code=400, detail="Use either project_id or free, not both.")

    statement = select(Credential).where(Credential.user_id == user.id)

    if project_id is not None:
        statement = statement.where(Credential.project_id == project_id)
    elif free:
        statement = statement.where(Credential.project_id.is_(None))
    
    statement = (
        statement
        .order_by(
            Credential.created_at.desc(),
            Credential.id.desc(),
        )
        .limit(limit)
        .offset(offset)
    )

    return list(db.scalars(statement).all())

@router.get("/{credential_id}", response_model=CredentialOut)
def get_credential(
    credential: OwnedCredential,
) -> Credential:
    return credential


@router.patch("/{credential_id}", response_model=CredentialOut)
def update_credential(
    credential_id: CredentialId,
    body: CredentialUpdate,
    db: Database,
    user: VaultUser,
) -> Credential:
    # Hold the row lock while reading the existing project association
    # and passing the update to the shared service.
    credential = cast(
        Credential,
        owned(
            db,
            user,
            "credentials",
            credential_id,
            lock=True,
        ),
    )

    project_id = (
        body.project_id
        if "project_id" in body.model_fields_set
        else credential.project_id
    )

    data = EncryptedWrite(
        owner_id=body.owner_id,
        crypto_id=credential.crypto_id,
        payload=body.payload,
        encryption_version=body.encryption_version,
        expected_revision=body.expected_revision,
        project_id=project_id,
    )

    return cast(
        Credential,
        write(
            db,
            user,
            "credentials",
            data,
            credential_id,
        ),
    )


@router.post("/{credential_id}/reveal", response_model=RevealOut)
def mark_revealed(
    credential_id: CredentialId,
    db: Database,
    user: VaultUser,
) -> RevealOut:
    result = db.execute(
        update(Credential)
        .where(
            Credential.id == credential_id,
            Credential.user_id == user.id,
        )
        .values(
            last_revealed_at=func.now(),
            # Reveal metadata must not change the content timestamp.
            updated_at=Credential.updated_at,
        )
        .returning(Credential.last_revealed_at)
        .execution_options(synchronize_session=False)
    )

    row = result.first()
    if row is None:
        db.rollback()
        raise HTTPException(
            status_code=404,
            detail="Credential not found.",
        )

    last_revealed_at = row[0]
    commit_metadata_change(db)

    return RevealOut(last_revealed_at=last_revealed_at)


@router.delete("/{credential_id}", status_code=204)
def delete_credential(
    credential: OwnedCredential,
    db: Database,
) -> Response:
    db.delete(credential)
    commit_metadata_change(db)
    return Response(status_code=204)
