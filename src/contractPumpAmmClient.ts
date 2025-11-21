import {
  VersionedTransaction,
  SystemProgram,
  TransactionMessage,
  PublicKey,
  LAMPORTS_PER_SOL,
  TransactionInstruction,
  Transaction,
} from "@solana/web3.js";
import { connection, AlchemyFeePayerResponse, admin } from "./config";
import {
  createAssociatedTokenAccountInstruction,
  createSyncNativeInstruction,
  getAssociatedTokenAddress,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAccount,
} from "@solana/spl-token";
import * as dotenv from "dotenv";
import { sha256 } from "@noble/hashes/sha256";
import { serialize, Schema } from "borsh";
dotenv.config();

class Args {
  base_amount_out: bigint;
  max_quote_amount_in: bigint;
  constructor(fields: {
    base_amount_out: bigint;
    max_quote_amount_in: bigint;
  }) {
    this.base_amount_out = fields.base_amount_out;
    this.max_quote_amount_in = fields.max_quote_amount_in;
  }
}

async function main() {
  console.log("Script started ✅");

  const mint = new PublicKey("HzGCGbs5K2ZW1WF1y8KPRMRZ7U7K3u65hNFeUbeGN9m");
  const SOL = new PublicKey("So11111111111111111111111111111111111111112");
  const PumpFunAmmProgram = new PublicKey(
    "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA",
  );
  const PumpFunAmmGlobalConfig = new PublicKey(
    "ADyA8hdefvWN2dbGGWFotbzWxrAvLW83WG6QCVXvJKqw",
  );
  const pool = new PublicKey("91KCx8VWb8fVTGTjgExFWuXaP9BoJjgAGfx37b9aRJn");
  const poolBaseTokenAccount = new PublicKey(
    "26FENhyPornR3Yc2HcXsx5v4cq4kcj3dpE96sSjsNjAe",
  );
  const poolQuoteTokenAccount = new PublicKey(
    "ARLZDt7jGxBPzwaSZt9uYkwAgZHC2eCfSN6XETDSetvv",
  );
  const protocolFee = new PublicKey(
    "GesfTA3X2arioaHp8bbKdjG9vJtskViWACZoYvxp4twS",
  );
  const protocolFeeRecipientTokenAccount = new PublicKey(
    "C93K8DX4YsABYJtHX9awzgZW3LWzBqBVezEbbLJH4yet",
  );
  const EVENT_AUTHORITY = new PublicKey(
    "GS4CU59F31iL7aR2Q8zVS8DRrcRnXX1yjQ66TqNVQnaR",
  );
  const coinCreatorVaultATA = new PublicKey(
    "J5ui6HDdL8hc3TdE63fvQSt1hv1awwcfwFAnfWK2hdMd",
  );
  const coinCreatorVaultAuthority = new PublicKey(
    "389r1jJ28ntmu8ecG1sNkvMoP8yM2jnDLYKANepu2ix9",
  );
  const feeConfig = new PublicKey(
    "5PHirr8joyTMp9JMm6nW7hNDVyEYdkzDqazxPD7RaTjx",
  );
  const feeProgram = new PublicKey(
    "pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ",
  );
  const globalVolumeAccumulator = new PublicKey(
    "C2aFPdENg4A2HQsmrd5rTw5TaYBX5Ku887cWjbFKtZpw",
  );
  const [userVolumeAccumulator] = AmmUserVolumeAccumulatorPda(
    admin.publicKey,
    PumpFunAmmProgram,
  );

  let instructions = [];

  // 1. 建立wsol ata
  const ataAddress = await getAssociatedTokenAddress(
    mint,
    admin.publicKey,
    false,
    TOKEN_2022_PROGRAM_ID,
  );

  const wsolAddress = await getAssociatedTokenAddress(SOL, admin.publicKey);

  let shouldWsolCreate = false;
  // ❗ 判断 ATA 是否存在（最可靠）
  try {
    await getAccount(connection, wsolAddress);
  } catch (e) {
    // 账户不存在时 getAccount 会 throw
    shouldWsolCreate = true;
  }

  if (shouldWsolCreate) {
    console.log("wsolAddress: ", wsolAddress);
    // owner = token 持有人 (不是 Mint)

    const ataIx = createAssociatedTokenAccountInstruction(
      new PublicKey("Amh6quo1FcmL16Qmzdugzjq3Lv1zXzTW7ktswyLDzits"), // 谁付费 → 必须 signer
      wsolAddress, // 你提前计算好的 ATA (可用 getAssociatedTokenAddress)
      admin.publicKey, // token owner
      SOL, // token mint,
    );
    instructions.push(ataIx);
  }

  // 💸 3️⃣ 转 SOL 到该 ATA
  const transferIx = SystemProgram.transfer({
    fromPubkey: admin.publicKey,
    toPubkey: wsolAddress,
    lamports: 0.1 * LAMPORTS_PER_SOL, // 0.1 SOL → WSOL
  });

  instructions.push(transferIx);

  // 🔄 4️⃣ SyncNative，把 SOL 数量同步为 Token balance
  const syncIx = createSyncNativeInstruction(wsolAddress);
  instructions.push(syncIx);

  // 2. 定义参数的 Borsh schema

  const schema = new Map([
    [
      Args,
      {
        kind: "struct",
        fields: [
          ["base_amount_out", "u64"],
          ["max_quote_amount_in", "u64"],
        ],
      },
    ],
  ]);

  // 3. 序列化参数
  const args = new Args({
    base_amount_out: BigInt(1000),
    max_quote_amount_in: BigInt(1000000),
  });
  const serializedArgs = serialize(schema, args); // Uint8Array

  // 方法标识符
  const discriminator = Buffer.from(sha256("global:buy")).subarray(0, 8);
  const argsData = Buffer.concat([discriminator, serializedArgs]);

  // 4，构造instruction
  // 4.1 构建accounts
  const accounts = [
    { pubkey: pool, isSigner: false, isWritable: true }, // pool
    { pubkey: admin.publicKey, isSigner: true, isWritable: true }, // user
    { pubkey: PumpFunAmmGlobalConfig, isSigner: false, isWritable: false }, // global config
    { pubkey: mint, isSigner: false, isWritable: false }, // base mint
    { pubkey: SOL, isSigner: false, isWritable: false }, // quote mint
    { pubkey: ataAddress, isSigner: false, isWritable: true }, // user base token account
    { pubkey: wsolAddress, isSigner: false, isWritable: true }, // user quote token account
    { pubkey: poolBaseTokenAccount, isSigner: false, isWritable: true }, // pool base token account
    { pubkey: poolQuoteTokenAccount, isSigner: false, isWritable: true }, // pool quote token account
    { pubkey: protocolFee, isSigner: false, isWritable: false }, //protocol fee
    {
      pubkey: protocolFeeRecipientTokenAccount,
      isSigner: false,
      isWritable: true,
    }, // protocol fee recipient token account
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false }, // base token program
    { pubkey: TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // quote token program
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }, // system program
    { pubkey: ASSOCIATED_TOKEN_PROGRAM_ID, isSigner: false, isWritable: false }, // associate program
    { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false }, // event authority
    { pubkey: PumpFunAmmProgram, isSigner: false, isWritable: false }, // program
    { pubkey: coinCreatorVaultATA, isSigner: false, isWritable: true }, // coin creator vault ata
    { pubkey: coinCreatorVaultAuthority, isSigner: false, isWritable: false }, // coin creator vault authority
    { pubkey: globalVolumeAccumulator, isSigner: false, isWritable: true }, // global volume accumulator
    { pubkey: userVolumeAccumulator, isSigner: false, isWritable: true }, // user volume accumulator
    { pubkey: feeConfig, isSigner: false, isWritable: false }, // fee config
    { pubkey: feeProgram, isSigner: false, isWritable: false }, // fee program
  ];

  const buy_ix = new TransactionInstruction({
    keys: accounts,
    programId: PumpFunAmmProgram,
    data: Buffer.from(argsData),
  });

  instructions.push(buy_ix);

  const { blockhash } = await connection.getLatestBlockhash();

  const message = new TransactionMessage({
    payerKey: new PublicKey(
      // Placeholder: Set this to an address different than any other address included in the tx, will be replaced by alchemy's feePayer
      "Amh6quo1FcmL16Qmzdugzjq3Lv1zXzTW7ktswyLDzits",
    ),
    recentBlockhash: blockhash,
    instructions,
  }).compileToV0Message();

  const transaction = new VersionedTransaction(message);

  const serializedTx = Buffer.from(transaction.serialize()).toString("base64");

  console.log("serializedTx: ", serializedTx);

  const url = `https://solana-devnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      id: 1,
      jsonrpc: "2.0",
      method: "alchemy_requestFeePayer",
      params: [
        {
          policyId: process.env.POLICY_ID,
          serializedTransaction: serializedTx,
        },
      ],
    }),
  });

  console.log("response: ", response);

  const data = (await response.json()) as AlchemyFeePayerResponse;
  const sponsoredSerializedTransaction = data.result?.serializedTransaction;
  console.log(
    "sponsoredSerializedTransaction: ",
    sponsoredSerializedTransaction,
  );

  if (!sponsoredSerializedTransaction) {
    throw new Error("No serializedTransaction found in sponsor response");
  }

  const tx = VersionedTransaction.deserialize(
    Buffer.from(sponsoredSerializedTransaction, "base64"),
  );
  tx.sign([admin]);

  const signature = await connection.sendRawTransaction(tx.serialize());

  console.log("signature: ", signature);

  return serializedTx;
}

// 1. 生成 8 字节 discriminator
async function anchorDiscriminator(name: string) {
  return sha256("global:" + name).slice(0, 8);
}

function AmmUserVolumeAccumulatorPda(
  user: PublicKey,
  programId: PublicKey,
): [PublicKey, number] {
  return PublicKey.findProgramAddressSync(
    [Buffer.from("user_volume_accumulator"), user.toBuffer()],
    programId,
  );
}

// Export the serializedTx for potential external use
export let serializedTx: string;

main()
  .then((tx) => {
    serializedTx = tx;
  })
  .catch((error) => {
    console.error("Error in main function:", error);
  });
