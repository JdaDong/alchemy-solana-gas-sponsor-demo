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
  getAssociatedTokenAddress,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
  getAccount,
  createAssociatedTokenAccountInstruction,
} from "@solana/spl-token";
import * as dotenv from "dotenv";
import { sha256 } from "@noble/hashes/sha256";
import { serialize, Schema } from "borsh";
dotenv.config();

class Args {
  amount: bigint;
  max_sol_cost: bigint;
  constructor(fields: { amount: bigint; max_sol_cost: bigint }) {
    this.amount = fields.amount;
    this.max_sol_cost = fields.max_sol_cost;
  }
}

async function main() {
  console.log("Script started ✅");

  const url = `https://solana-devnet.g.alchemy.com/v2/${process.env.ALCHEMY_API_KEY}`;

  const mint = new PublicKey("AQ6zkzEYBcCTFEUhyFjq9ZkNp9wisx97B84taqLKYCyt");

  const PumpFunProgram = new PublicKey(
    "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P",
  );
  const PumpFunGlobalConfig = new PublicKey(
    "4wTV1YmiEkRvAtNtsSGPtUrqRYQMe5SKy2uB4Jjaxnjf",
  );
  const bonding_curve = new PublicKey(
    "FP84mhttueN7AW4T2vo15FMchq2Hq4pLG2umadVS6sZn",
  );
  const associated_bonding_curve = new PublicKey(
    "9Am8SNyhLHacZK2KMx4wx73uZ8drPTbiGzMtc9M62EGL",
  );
  const fee_recipient = new PublicKey(
    "68yFSZxzLWJXkxxRGydZ63C6mHx1NLEDWmwN9Lb5yySg",
  );
  const EVENT_AUTHORITY = new PublicKey(
    "Ce6TQqeHC9p8KetsN6JsjHK7UTZk7nasjjnr7XxXp9F1",
  );
  const feeConfig = new PublicKey(
    "8Wf5TiAheLUqBrKXeYg2JtAFFMWtKdG2BSFgqUcPVwTt",
  );
  const feeProgram = new PublicKey(
    "pfeeUxB6jkeY1Hxd7CsFCAjcbHA9rWtchMGdZ6VojVZ",
  );
  const globalVolumeAccumulator = new PublicKey(
    "Hq2wp8uJ9jCPsYgNHex8RtqdvMPfVGoYwjvF1ATiwn2Y",
  );
  const [userVolumeAccumulator] = PumpUserVolumeAccumulatorPda(
    admin.publicKey,
    PumpFunProgram,
  );

  const creatorVault = new PublicKey(
    "CBCBTMmnZLVaa2VSDeJmBrSjyMPXJ9UH8Ba8EmEC77GK",
  );
  console.log("creatorVault: ", creatorVault);

  let instructions = [];

  // 1. 建立wsol ata

  const ataAddress = await getAssociatedTokenAddress(
    mint,
    admin.publicKey,
    false,
    TOKEN_2022_PROGRAM_ID,
  );

  let shouldCreate = false;
  // ❗ 判断 ATA 是否存在（最可靠）
  try {
    await getAccount(
      connection,
      ataAddress,
      "confirmed",
      TOKEN_2022_PROGRAM_ID,
    );
  } catch (e) {
    // 账户不存在时 getAccount 会 throw
    shouldCreate = true;
  }

  if (shouldCreate) {
    console.log("should create");
    const create_ix = createAssociatedTokenAccountInstruction(
      new PublicKey("Amh6quo1FcmL16Qmzdugzjq3Lv1zXzTW7ktswyLDzits"), // 付款人
      ataAddress, // 要创建的 ATA 地址
      admin.publicKey, // ATA 的 owner
      mint, // mint
      TOKEN_2022_PROGRAM_ID,
    );
    instructions.push(create_ix);
  }

  // 2. 定义参数的 Borsh schema

  const schema = new Map([
    // amount: u64, max_sol_cost: u64
    [
      Args,
      {
        kind: "struct",
        fields: [
          ["amount", "u64"],
          ["max_sol_cost", "u64"],
        ],
      },
    ],
  ]);

  // 3. 序列化参数
  const args = new Args({ amount: BigInt(1), max_sol_cost: BigInt(1000000) });
  const serializedArgs = serialize(schema, args); // Uint8Array

  // 方法标识符
  const discriminator = Buffer.from(sha256("global:buy")).subarray(0, 8);
  const argsData = Buffer.concat([discriminator, serializedArgs]);

  // 4，构造instruction
  // 4.1 构建accounts
  const accounts = [
    { pubkey: PumpFunGlobalConfig, isSigner: false, isWritable: false }, // global
    { pubkey: fee_recipient, isSigner: false, isWritable: true }, // fee_recipient
    { pubkey: mint, isSigner: false, isWritable: false }, // mint
    { pubkey: bonding_curve, isSigner: false, isWritable: true }, // bonding curve
    { pubkey: associated_bonding_curve, isSigner: false, isWritable: true }, // associated_bonding_curve
    { pubkey: ataAddress, isSigner: false, isWritable: true }, // associated_user
    { pubkey: admin.publicKey, isSigner: true, isWritable: true }, // user
    { pubkey: SystemProgram.programId, isSigner: false, isWritable: false }, // system program
    { pubkey: TOKEN_2022_PROGRAM_ID, isSigner: false, isWritable: false }, // token program
    { pubkey: creatorVault, isSigner: false, isWritable: true }, // creator vault
    { pubkey: EVENT_AUTHORITY, isSigner: false, isWritable: false }, // event authority
    { pubkey: PumpFunProgram, isSigner: false, isWritable: false }, // program
    { pubkey: globalVolumeAccumulator, isSigner: false, isWritable: false }, // global_volume_accumulator
    { pubkey: userVolumeAccumulator, isSigner: false, isWritable: true }, // user_volume_accumulator
    { pubkey: feeConfig, isSigner: false, isWritable: false }, // fee config
    { pubkey: feeProgram, isSigner: false, isWritable: false }, // fee program
  ];

  const buy_ix = new TransactionInstruction({
    keys: accounts,
    programId: PumpFunProgram,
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

function PumpUserVolumeAccumulatorPda(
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
