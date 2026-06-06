export abstract class Op {
  static transfer = 0xf8a7ea5;
  static transfer_notification = 0x7362d09c;
  static internal_transfer = 0x178d4519;
  static excesses = 0xd53276db;
  static burn = 0x595f07bc;
  static burn_notification = 0x7bdd97de;
  static forced_transfer = 0x7b9d6b43;
  static tokens_unfrozen = 0x62b603f9;

  static provide_wallet_address = 0x2c76b973;
  static take_wallet_address = 0xd1735400;
  static mint = 21;
  static change_admin = 3;
  static change_content = 4;

  //  from ERC-3643
  static set_name = 0xb5397cbe;
  static set_symbol = 0x2eda987f;
  static set_onchainid = 0x861bc133;
  static set_identity_registry = 0x1c33aec0;
  static pause = 0x71c9706c;
  static unpause = 0x6ce6a725;
  static set_address_frozen =  0x8c9edf;
  static freeze_partial_tokens =  0x66a0d27e;
  static unfreeze_partial_tokens =  0xa6613b43;

  // batch ops
  static batch_transfer = 0xa679fa69;
  static batch_mint = 0xf52b8289;
  static batch_burn = 0xa3616cec;
  static batch_freeze = 0xf7343a67;
  static batch_unfreeze = 0x4b057b35;
  static batch_forced_transfer =  0x338dfffe;
  static batch_set_address_frozen =  0xc590acae;
  static batch_freeze_partial_tokens =  0xcae2d8e2;
  static batch_unfreeze_partial_tokens =  0x9b40bb09;


  //  from ERC-20
  static approve = 0xe8c15681;
  static transfer_from = 0xff3caf07;
  static allowance_request = 0x4fe03635;
  static allowance_response = 0x80c36b4;
  static approval_notification = 0xf67060e4;

  //  from AgentRole
  static add_agent = 0xca984b86;
  static remove_agent = 0xf97aa031;

// new ops
  static permission_to_transfer =  0x6ef42181;
  static verify_identity =  0x66ece0ab;
  static can_transfer =  0x90ce5faf;
  static transfer_permission_granted =  0x60357ceb;
  static call_register_identity = 0x9567d773;

}

export abstract class Errors {
  static not_admin  = 73;
  static unouthorized_burn = 74;
  static discovery_fee_not_matched = 75;
  static wrong_op = 0xffff;
  static not_owner = 705;
  static not_enough_ton = 709;
  static not_enough_gas = 707;
  static not_valid_wallet = 707;
  static wrong_workchain = 333;
  static balance_error   = 706;
  static malformed_forward_payload = 708;
  static not_token = 710;
  static wallet_is_frozen   = 601;
  static transfer_not_possible   = 602;
  static not_enough_frozen_tokens   = 603;
  static token_is_paused   = 801;
  static token_is_not_paused   = 802;
  static insufficient_allowance   = 803;
}

