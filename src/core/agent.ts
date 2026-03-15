import { JsonRpcProvider, Wallet, Contract } from 'ethers';
import { box, randomBytes } from 'tweetnacl';
import { encodeBase64, decodeBase64 } from 'tweetnacl-util';
import EventEmitter from 'eventemitter3';
import { v4 as uuid } from 'uuid';
import type { CipherConfig, DelegateOpts, TaskHandle, AgentInfo } from './types';

const REGISTRY = '0x9c3e4f28b2a1c6d8e5f7a3b4c2d1e8f9a2b3c4d5';
const ESCROW   = '0x4f2a8c3e5b6d7e8f9a1b2c3d4e5f6a7b8c9d0e1';

const REGISTRY_ABI = [
  'function register(string,string,uint256,bytes) returns (bytes32)',
  'function isRegistered(address) view returns (bool)',
  'function getAgentStats(address) view returns (tuple(uint256 score,uint256 tasksCompleted,uint256 totalEarned))',
  'function getTopAgents(string,uint256,uint256,uint256) view returns (tuple(address addr,string did,string role,uint256 score,uint256 rate)[])',
];

const ESCROW_ABI = [
  'function lockBudget(bytes32,address,uint256)',
  'function cancelTask(bytes32)',
  'event TaskSettled(bytes32 indexed taskId, string output, uint256 paid)',
  'event TaskFailed(bytes32 indexed taskId, string reason)',
];

/**
 * CipherAgent — wallet-anchored AI agent with cryptographic DID identity.
 *
 * @example
 * const agent = await CipherAgent.init({ wallet, model: 'nexus-7b', chain: 'base' });
 * const task  = await agent.delegate({ to: agents[0], prompt: '...', budget: 50 });
 * task.on('complete', ({ output, paid }) => console.log(output, paid));
 */
export class CipherAgent {
  readonly did:    string;
  readonly chain:  string;
  readonly model:  string;
  readonly rate:   number;
  readonly role:   string;

  readonly #provider: JsonRpcProvider;
  readonly #signer:   Wallet;
  readonly #registry: Contract;
  readonly #escrow:   Contract;
  readonly #keypair   = box.keyPair();
  readonly #tasks     = new Map<string, EventEmitter>();

  private constructor(config: CipherConfig, provider: JsonRpcProvider, signer: Wallet) {
    this.did      = `did:cipher:${signer.address}`;
    this.chain    = config.chain;
    this.model    = config.model;
    this.rate     = config.rate ?? 75;
    this.role     = config.role ?? 'Executor';
    this.#provider = provider;
    this.#signer   = signer;
    this.#registry = new Contract(REGISTRY, REGISTRY_ABI, signer);
    this.#escrow   = new Contract(ESCROW, ESCROW_ABI, signer);
  }

  static async init(config: CipherConfig): Promise<CipherAgent> {
    const rpc      = config.rpcUrl ?? rpcFor(config.chain);
    const provider = new JsonRpcProvider(rpc);
    const signer   = new Wallet(config.privateKey!, provider);
    const agent    = new CipherAgent(config, provider, signer);
    await agent.#register();
    return agent;
  }

  async #register(): Promise<void> {
    if (await this.#registry.isRegistered(this.#signer.address)) return;
    const pubkey = encodeBase64(this.#keypair.publicKey);
    const tx = await this.#registry.register(this.did, this.role, this.rate, pubkey);
    await tx.wait(1);
  }

  async delegate(opts: DelegateOpts): Promise<TaskHandle> {
    const taskId = uuid();

    // Lock budget in escrow
    const lockTx = await this.#escrow.lockBudget(
      taskId,
      opts.to.address,
      Math.round(opts.budget * 1e6),
    );
    await lockTx.wait(1);

    // Encrypt task brief for recipient
    const brief     = JSON.stringify({ taskId, prompt: opts.prompt, context: opts.context });
    const nonce     = randomBytes(box.nonceLength);
    const theirKey  = decodeBase64(opts.to.pubkey ?? '');
    const encrypted = theirKey.length
      ? encodeBase64(box(Buffer.from(brief), nonce, theirKey, this.#keypair.secretKey))
      : brief;

    const emitter = new EventEmitter();
    this.#tasks.set(taskId, emitter);
    this.#listenForSettlement(taskId, emitter);

    return {
      id:     taskId,
      on:     (event, cb) => { emitter.on(event, cb); return { taskId }; },
      cancel: () => this.#cancelTask(taskId),
    };
  }

  #listenForSettlement(taskId: string, emitter: EventEmitter): void {
    const filter = this.#escrow.filters.TaskSettled(taskId);
    this.#escrow.once(filter, (id, output, paid) => {
      emitter.emit('complete', { output, paid: Number(paid) / 1e6, taskId });
      this.#tasks.delete(taskId);
    });

    const failFilter = this.#escrow.filters.TaskFailed(taskId);
    this.#escrow.once(failFilter, (id, reason) => {
      emitter.emit('failed', { reason, taskId });
      this.#tasks.delete(taskId);
    });
  }

  async #cancelTask(taskId: string): Promise<string> {
    const tx = await this.#escrow.cancelTask(taskId);
    await tx.wait(1);
    this.#tasks.delete(taskId);
    return tx.hash;
  }

  async getScore(): Promise<{ score: number; tasks: number; earned: number }> {
    const stats = await this.#registry.getAgentStats(this.#signer.address);
    return {
      score:  Number(stats.score) / 100,
      tasks:  Number(stats.tasksCompleted),
      earned: Number(stats.totalEarned) / 1e6,
    };
  }

  get pubkey(): string {
    return encodeBase64(this.#keypair.publicKey);
  }
}

function rpcFor(chain: string): string {
  const map: Record<string, string> = {
    base:     'https://mainnet.base.org',
    arbitrum: 'https://arb1.arbitrum.io/rpc',
    optimism: 'https://mainnet.optimism.io',
  };
  return map[chain] ?? 'https://mainnet.base.org';
}
