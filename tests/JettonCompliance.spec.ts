import { Blockchain, SandboxContract, TreasuryContract } from '@ton/sandbox';
import { Cell, toNano, Address, beginCell } from "@ton/core";
import { JettonWallet } from '../wrappers/JettonWallet';
import { JettonMaster, jettonContentToCell } from '../wrappers/JettonMaster';
import '@ton/test-utils';
import { compile } from '@ton/blueprint';
import { Errors, Op } from "../wrappers/JettonConstants";
import { printDebugLogs } from "./utils";

/*
  Allowlist-compliance tests — feature/allowlist-compliance

  Covers the custom compliance layer on top of the standard jetton:
    - admin manages a per-wallet `allowed` flag via the master (set_allowed)
    - a transfer requires BOTH parties to be allowlisted:
        * sender-side  : sender wallet rejects (throws) if the sender is not allowed
        * recipient-side: recipient wallet rejects internal_transfer if the recipient
                          is not allowed; the message bounces and the sender's balance
                          is restored (standard on_bounce handling)

  ASSUMPTIONS — align these with your actual implementation on this branch:
    - JettonMaster.sendSetAllowed(via, owner, allowed)   // admin op; deploys the
                                                          // target wallet (with state-init)
                                                          // if it does not exist yet
    - JettonWallet.getAllowed(): Promise<boolean>         // getter for the flag
    - Errors.not_allowed                                  // exit code for a blocked transfer
    - mint requires the recipient to be allowlisted       // realistic for a regulated token
    - sendTransfer signature matches your wrapper (adjust the args below)
*/

describe('Jetton allowlist compliance', () => {
  let jwallet_code: Cell;
  let master_code: Cell;
  let blockchain: Blockchain;
  let deployer: SandboxContract<TreasuryContract>; // admin
  let alice: SandboxContract<TreasuryContract>;
  let bob: SandboxContract<TreasuryContract>;
  let jettonMaster: SandboxContract<JettonMaster>;
  let userWallet: (addr: Address) => Promise<SandboxContract<JettonWallet>>;
  let defaultContent: Cell;

  beforeAll(async () => {
    jwallet_code = await compile('JettonWallet');
    master_code = await compile('JettonMaster');
    defaultContent = jettonContentToCell({ type: 1, uri: 'https://testjetton.org/content.json' });
  });

  beforeEach(async () => {
    blockchain = await Blockchain.create();
    blockchain.verbosity = {
      ...blockchain.verbosity,
      vmLogs: 'vm_logs',
      print: false,
    };

    deployer = await blockchain.treasury('deployer');
    alice = await blockchain.treasury('alice');
    bob = await blockchain.treasury('bob');

    jettonMaster = blockchain.openContract(
      JettonMaster.createFromConfig(
        { admin: deployer.address, content: defaultContent, wallet_code: jwallet_code },
        master_code,
      ),
    );
    await jettonMaster.sendDeploy(deployer.getSender(), toNano('100'));

    userWallet = async (addr: Address) =>
      blockchain.openContract(JettonWallet.createFromAddress(await jettonMaster.getWalletAddress(addr)));
  });

  // helper: allowlist an address, then mint a starting balance to it
  const allowAndMint = async (to: Address, amount: bigint) => {
    await jettonMaster.sendSetAllowed(deployer.getSender(), to, true);
    await jettonMaster.sendMint(deployer.getSender(), to, amount, toNano('0.05'), toNano('1'));
  };

  it('admin can allowlist an address', async () => {
    const aliceJettonWalletAddress = await jettonMaster.getWalletAddress(alice.address);

    const mintResult = await jettonMaster.sendMint(deployer.getSender(), alice.address, toNano('100'), toNano('0.05'), toNano('1'));
    expect(mintResult.transactions).toHaveTransaction({
      from: jettonMaster.address,
      to: aliceJettonWalletAddress,
      op: Op.internal_transfer,
      deploy: true,
    });

    const res = await jettonMaster.sendSetAllowed(deployer.getSender(), alice.address, true);
    expect(res.transactions).toHaveTransaction({
      from: deployer.address,
      on: jettonMaster.address,
      success: true,
    });

    expect(res.transactions).toHaveTransaction({
      from: jettonMaster.address,
      to: aliceJettonWalletAddress,
      op: Op.set_status,
      success: true,
    });

    const aliceJettonWallet = await userWallet(alice.address);
    expect(await aliceJettonWallet.getAllowed()).toBe(true);
  });

  it('admin can revoke an address', async () => {
    // mint first so alice's wallet exists; set_allowed does not deploy an absent wallet
    await jettonMaster.sendMint(deployer.getSender(), alice.address, toNano('100'), toNano('0.05'), toNano('1'));
    const aliceWallet = await userWallet(alice.address);

    await jettonMaster.sendSetAllowed(deployer.getSender(), alice.address, true);
    expect(await aliceWallet.getAllowed()).toBe(true); // granted...

    await jettonMaster.sendSetAllowed(deployer.getSender(), alice.address, false);
    expect(await aliceWallet.getAllowed()).toBe(false); // ...then revoked
  });

  it('non-admin cannot change the allowlist', async () => {
    const res = await jettonMaster.sendSetAllowed(alice.getSender(), bob.address, true);
    expect(res.transactions).toHaveTransaction({
      from: alice.address,
      on: jettonMaster.address,
      aborted: true,
      exitCode: Errors.not_admin,
    });
  });

  it('transfer succeeds when both sender and recipient are allowlisted', async () => {
    await allowAndMint(alice.address, toNano('100'));
    await jettonMaster.sendSetAllowed(deployer.getSender(), bob.address, true);

    const aliceWallet = await userWallet(alice.address);
    const bobWallet = await userWallet(bob.address);
    const amount = toNano('10');

    const res = await aliceWallet.sendTransfer(
      alice.getSender(), toNano('0.1'), amount, bob.address, alice.address, beginCell().endCell(), toNano('0.05'), beginCell().endCell(),
    );
    expect(res.transactions).toHaveTransaction({
      from: aliceWallet.address,
      on: bobWallet.address,
      success: true,
    });

    expect(await aliceWallet.getJettonBalance()).toEqual(toNano('90'));
    expect(await bobWallet.getJettonBalance()).toEqual(amount);
  });

  it('transfer is rejected when the sender is not allowlisted', async () => {
    await allowAndMint(alice.address, toNano('100'));
    await jettonMaster.sendSetAllowed(deployer.getSender(), bob.address, true);
    // revoke the sender after minting
    await jettonMaster.sendSetAllowed(deployer.getSender(), alice.address, false);

    const aliceWallet = await userWallet(alice.address);
    const res = await aliceWallet.sendTransfer(
      alice.getSender(), toNano('0.1'), toNano('10'), bob.address, alice.address, beginCell().endCell(), toNano('0.05'), beginCell().endCell(),
    );

    expect(res.transactions).toHaveTransaction({
      from: alice.address,
      on: aliceWallet.address,
      aborted: true,
      exitCode: Errors.not_allowed,
    });
    expect(await aliceWallet.getJettonBalance()).toEqual(toNano('100')); // unchanged
  });

  it('transfer is bounced when the recipient is not allowlisted', async () => {
    await allowAndMint(alice.address, toNano('100'));
    // bob is intentionally NOT allowlisted

    const aliceWallet = await userWallet(alice.address);
    const bobWallet = await userWallet(bob.address);

    const res = await aliceWallet.sendTransfer(
      alice.getSender(), toNano('0.15'), toNano('10'), bob.address, alice.address, beginCell().endCell(), toNano('0.05'), beginCell().endCell(),
    );

    // recipient wallet rejects the internal_transfer ...
    expect(res.transactions).toHaveTransaction({
      on: bobWallet.address,
      aborted: true,
      exitCode: Errors.not_allowed,
    });
    // ... and it bounces back to the sender wallet
    expect(res.transactions).toHaveTransaction({
      from: bobWallet.address,
      on: aliceWallet.address,
      inMessageBounced: true,
    });

    // balances restored: alice keeps her tokens, bob has none
    expect(await aliceWallet.getJettonBalance()).toEqual(toNano('100'));
    expect(await bobWallet.getJettonBalance()).toEqual(0n);
  });
});
