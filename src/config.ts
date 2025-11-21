import { Connection, Keypair } from "@solana/web3.js";
import * as dotenv from "dotenv";
import { fileURLToPath } from "url";
import fs from "fs";
import path from "path";
dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY;

const p = path.resolve(__dirname, "../src/keypairs/admin-key.json");
const raw = fs.readFileSync(p, "utf8");
const arr = JSON.parse(raw) as number[]; // 假定 json 是 number[] 格式（solana keypair）
export const admin = Keypair.fromSecretKey(Uint8Array.from(arr));
console.log(admin.publicKey.toBase58());

export const connection = new Connection(
  `https://solana-devnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`,
  { commitment: "confirmed" },
);

export interface AlchemyFeePayerResponse {
  result?: {
    serializedTransaction: string; // base64
  };
  error?: any;
}
