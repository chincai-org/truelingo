import { createMemoryAdapter } from "../../src/storage/memory";
import { describeStorageContract } from "./contract";

describeStorageContract("memory storage adapter", async () =>
  createMemoryAdapter(),
);
