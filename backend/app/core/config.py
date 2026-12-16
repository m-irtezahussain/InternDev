from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy import URL


class Settings(BaseSettings):
    db_host: str = ""
    db_port: int = 5432
    db_user: str = ""
    db_password: str = ""
    db_name: str = ""
    db_sslmode: str = "require"
    backend_cors_origins: str = "http://localhost:3000"
    jwt_algorithm: str = "HS256"
    jwt_secret_key: str = ""
    jwt_access_token_expire_minutes: int = 30
    refresh_token_expiration_days: int = 14
    max_failed_logins: int = 5
    lockout_minutes: int = 30

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    @field_validator("db_sslmode", mode="before")
    @classmethod
    def normalize_sslmode(cls, value: object) -> str:
        normalized = str(value).strip().lower()
        if normalized in {"false", "0", "no", "off"}:
            return "disable"
        if normalized in {"true", "1", "yes", "on"}:
            return "require"
        return normalized

    @property
    def database_url(self) -> URL:
        return URL.create(
            drivername="postgresql+psycopg",
            username=self.db_user,
            password=self.db_password,
            host=self.db_host,
            port=self.db_port,
            database=self.db_name,
            query={"sslmode": self.db_sslmode},
        )

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]


settings = Settings()
