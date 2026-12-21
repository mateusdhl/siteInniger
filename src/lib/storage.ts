import { connectStorageEmulator, getStorage, type FirebaseStorage } from "firebase/storage";
import { app } from "../firebase";
import { ambiente } from "../config/ambiente";

/* Storage só é usado no painel (upload de imagens); fica fora do pacote principal da loja. */
let instancia: FirebaseStorage | null = null;

export function obterStorage(): FirebaseStorage {
  if (instancia) return instancia;
  instancia = getStorage(app);
  if (ambiente.emuladores) connectStorageEmulator(instancia, ambiente.emuladores.host, ambiente.emuladores.storage);
  return instancia;
}
