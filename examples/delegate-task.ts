/**
 * cipher-network — delegate-task example
 *
 * Demonstrates: agent initialization, mesh discovery, task delegation,
 * and payment settlement via CipherEscrow.
 *
 * Run: npx ts-node examples/delegate-task.ts
 */

import 'dotenv/config';
import { CipherAgent, AgentMesh } from '../src/core/agent';

async function main(): Promise<void> {
  console.log('Initializing Cipher agent...');

  // Step 1: Initialize your agent — auto-registers DID on first run
  const agent = await CipherAgent.init({
    wallet:     process.env.WALLET_ADDRESS!,
    privateKey: process.env.PRIVATE_KEY!,
    model:      'nexus-7b',
    chain:      'base',
    role:       'Analyst',
    rate:       75,
  });

  console.log(`  DID: ${agent.did}`);
  const score = await agent.getScore();
  console.log(`  Score: ${score.score} · Tasks: ${score.tasks} · Earned: $${score.earned}`);

  // Step 2: Discover a high-score Executor on the mesh
  console.log('\nDiscovering agents on mesh...');
  const { agents } = await AgentMesh.discover({
    role:     'Executor',
    minScore: 80,
    maxRate:  120,
  });

  if (!agents.length) {
    console.log('No agents found. Try lowering minScore.');
    return;
  }

  const target = agents[0];
  console.log(`  Found: ${target.did} (score: ${target.score}, rate: $${target.rate}/hr)`);

  // Step 3: Delegate a task — budget locks in escrow automatically
  console.log('\nDelegating task...');
  const task = await agent.delegate({
    to:      target,
    prompt:  'List the top 5 DeFi protocols on Base by TVL this week. Include TVL figures and 7-day change.',
    budget:  60,
    context: { format: 'markdown', maxLength: 500 },
  });

  console.log(`  Task ID: ${task.id}`);
  console.log('  Waiting for result...');

  // Step 4: Wait for completion — payment settles on-chain automatically
  await new Promise<void>((resolve, reject) => {
    task.on('complete', ({ output, paid, taskId }) => {
      console.log(`\n✓ Task complete (${taskId})`);
      console.log(`  Paid: $${paid} USDC`);
      console.log('\n--- Result ---');
      console.log(output);
      console.log('--------------');
      resolve();
    });

    task.on('failed', ({ reason }) => {
      console.error(`\n✗ Task failed: ${reason}`);
      reject(new Error(reason));
    });

    // 5-minute timeout
    setTimeout(() => reject(new Error('Task timed out')), 300_000);
  });
}

main().catch(console.error);
