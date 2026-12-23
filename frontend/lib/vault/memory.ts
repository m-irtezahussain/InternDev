"use client";
let vault:{owner:number;key:Uint8Array}|null=null;
let snapshot:{owner:number|null;unlocked:boolean}={owner:null,unlocked:false};
const lockedSnapshot={owner:null,unlocked:false};
const listeners=new Set<()=>void>();
let channel:BroadcastChannel|undefined;
function notify(){listeners.forEach(listener=>listener());}
function listen(){if(typeof window!=="undefined"&&typeof BroadcastChannel!=="undefined"&&!channel){channel=new BroadcastChannel("interndev-vault-lock");channel.onmessage=event=>{if(event.data==="lock")lockVault(false);};}}
export const subscribeVault=(listener:()=>void)=>{listen();listeners.add(listener);return()=>{listeners.delete(listener);};};
export const vaultSnapshot=()=>snapshot;
export const serverVaultSnapshot=()=>lockedSnapshot;
export function unlockVault(owner:number,key:Uint8Array){if(vault?.key!==key)vault?.key.fill(0);vault={owner,key};snapshot={owner,unlocked:true};notify();}
export function lockVault(broadcast=true){vault?.key.fill(0);vault=null;snapshot={owner:null,unlocked:false};notify();if(broadcast){listen();channel?.postMessage("lock");}}
export function activeVault(){if(!vault)throw new Error("Unlock your vault before accessing your items");return vault;}
