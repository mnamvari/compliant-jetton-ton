import { Address, OpenedContract, toNano } from '@ton/core';
import { NetworkProvider, UIProvider } from '@ton/blueprint';
import { JettonMaster } from '../wrappers/JettonMaster';
import { JettonWallet } from '../wrappers/JettonWallet';
import { promptAddress, promptAmount, promptBool, waitForTransaction, getAccountLastTx } from '../wrappers/ui-utils';

let jettonMaster: OpenedContract<JettonMaster>;

const adminActions = ['Mint', 'Set Allowed', 'Change Admin'];
const userActions = ['Jetton Info', 'Check Holder', 'Quit'];

const failedTransMessage = (ui: UIProvider) => {
  ui.write('Failed to get indication of transaction completion from API!\nCheck result manually, or try again\n');
};

// set_allowed assumes the target wallet already exists (onboarding order: mint, then set_allowed);
// a set_status to a never-minted wallet just bounces, so guard before sending
const holderWallet = async (provider: NetworkProvider, owner: Address) => {
  const walletAddress: Address = await jettonMaster.getWalletAddress(owner);
  const deployed = await provider.isContractDeployed(walletAddress);
  return { walletAddress, deployed };
};

const mintAction = async (provider: NetworkProvider, ui: UIProvider) => {
  const to = await promptAddress('Recipient owner address:', ui);
  const amount = toNano(await promptAmount('Jetton amount (in whole units):', ui));

  const lastLt = await getAccountLastTx(provider, jettonMaster.address);
  await jettonMaster.sendMint(provider.sender(), to, amount, toNano('0.05'), toNano('1'));

  if (await waitForTransaction(provider, jettonMaster.address, lastLt, 10)) {
    const { walletAddress } = await holderWallet(provider, to);
    const balance = await provider.open(JettonWallet.createFromAddress(walletAddress)).getJettonBalance();
    ui.write(`Minted. Wallet ${walletAddress} balance: ${balance}\n`);
    ui.write('Reminder: a freshly minted wallet starts denied — run Set Allowed to permit transfers.\n');
  } else {
    failedTransMessage(ui);
  }
};

const setAllowedAction = async (provider: NetworkProvider, ui: UIProvider) => {
  const owner = await promptAddress('Holder owner address:', ui);
  const allowed = await promptBool('Grant or revoke? (g/r)', ['g', 'r'], ui);

  const { walletAddress, deployed } = await holderWallet(provider, owner);
  if (!deployed) {
    ui.write('This owner has no jetton wallet yet — mint first (onboarding order: mint, then set_allowed).\n');
    return;
  }

  const lastLt = await getAccountLastTx(provider, jettonMaster.address);
  await jettonMaster.sendSetAllowed(provider.sender(), owner, allowed);

  if (await waitForTransaction(provider, walletAddress, lastLt, 10)) {
    const flag = await provider.open(JettonWallet.createFromAddress(walletAddress)).getAllowed();
    ui.write(`Wallet ${walletAddress} allowed: ${flag}\n`);
  } else {
    failedTransMessage(ui);
  }
};

const changeAdminAction = async (provider: NetworkProvider, ui: UIProvider) => {
  const newAdmin = await promptAddress('New admin address:', ui);
  const sure = await promptBool(`Hand admin over to ${newAdmin}? This demotes you to read-only actions. (y/n)`, ['y', 'n'], ui);
  if (!sure) return;

  const lastLt = await getAccountLastTx(provider, jettonMaster.address);
  await jettonMaster.sendChangeAdmin(provider.sender(), newAdmin);

  if (await waitForTransaction(provider, jettonMaster.address, lastLt, 10)) {
    ui.write(`Admin is now: ${await jettonMaster.getAdminAddress()}\n`);
  } else {
    failedTransMessage(ui);
  }
};

const jettonInfoAction = async (ui: UIProvider) => {
  const data = await jettonMaster.getJettonData();
  ui.write(`Total supply: ${data.totalSupply}\n`);
  ui.write(`Admin: ${data.adminAddress}\n`);
  ui.write(`Mintable: ${data.mintable}\n`);
};

const checkHolderAction = async (provider: NetworkProvider, ui: UIProvider) => {
  const owner = await promptAddress('Holder owner address:', ui);
  const { walletAddress, deployed } = await holderWallet(provider, owner);
  ui.write(`Jetton wallet: ${walletAddress}\n`);
  if (!deployed) {
    ui.write('No wallet deployed (never minted) — effectively denied under deny-by-default.\n');
    return;
  }
  const wallet = provider.open(JettonWallet.createFromAddress(walletAddress));
  ui.write(`Balance: ${await wallet.getJettonBalance()}\n`);
  ui.write(`Allowed: ${await wallet.getAllowed()}\n`);
};

export async function run(provider: NetworkProvider) {
  const ui = provider.ui();
  const sender = provider.sender();

  const fallback = process.env.JETTON_MASTER_ADDRESS ? Address.parse(process.env.JETTON_MASTER_ADDRESS) : undefined;
  const masterAddress = await promptAddress('Jetton Master address:', ui, fallback);

  if (!(await provider.isContractDeployed(masterAddress))) {
    ui.write('This contract is not active! Deploy it first (deployJettonMaster).\n');
    return;
  }

  jettonMaster = provider.open(JettonMaster.createFromAddress(masterAddress));

  const admin: Address = await jettonMaster.getAdminAddress();
  const isAdmin = sender.address !== undefined && admin.equals(sender.address);
  const actionList = isAdmin ? [...adminActions, ...userActions] : userActions;
  ui.write(isAdmin ? 'Current wallet is the Jetton admin.\n' : 'Current wallet is not the admin — read-only actions available.\n');

  let done = false;
  do {
    const action = await ui.choose('Pick action:', actionList, (c) => c);
    switch (action) {
      case 'Mint':
        await mintAction(provider, ui);
        break;
      case 'Set Allowed':
        await setAllowedAction(provider, ui);
        break;
      case 'Change Admin':
        await changeAdminAction(provider, ui);
        break;
      case 'Jetton Info':
        await jettonInfoAction(ui);
        break;
      case 'Check Holder':
        await checkHolderAction(provider, ui);
        break;
      case 'Quit':
        done = true;
        break;
    }
  } while (!done);
}
