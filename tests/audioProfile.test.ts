import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAudioProfilePatch,
  defaultAudioProfileSelection,
  normalizeAudioProfile,
} from "../services/audioProfile.ts";

const contact: any = {
  id: "c1",
  remarkName: "示例客户",
  nickname: "示例客户",
  phoneNumber: "13900000000",
  address: "",
  tags: [],
  dealProducts: [],
  intentProducts: [],
  progressHistory: [],
};

test("audio basics keep exact numbers, normalize full birthdays and ignore guesses", () => {
  const profile = normalizeAudioProfile({
    phoneNumber: "138 0000 0000",
    birthday: "1990年1月2日",
    idCard: "001234567890123456",
    bankAccount: "00001234567890",
    address: "深圳市福田区",
    remarkName: "不应写入",
  });
  assert.deepEqual(profile, {
    phoneNumber: "138 0000 0000",
    birthday: "1990-01-02",
    idCard: "001234567890123456",
    bankAccount: "00001234567890",
    address: "深圳市福田区",
  });
  assert.deepEqual(
    normalizeAudioProfile({
      phoneNumber: "未提及",
      birthday: "生日在冬天",
      address: "待补充",
    }),
    {},
  );
});

test("conflicting existing basics are not selected by default", () => {
  const profile = {
    phoneNumber: "13800000000",
    birthday: "1990-01-02",
    address: "深圳市福田区",
  };
  const selected = defaultAudioProfileSelection(profile, contact);
  assert.equal(selected.phoneNumber, false);
  assert.equal(selected.birthday, true);
  assert.equal(selected.address, true);
});

test("only checked profile fields are written and unchanged fields are skipped", () => {
  const profile = {
    phoneNumber: "13800000000",
    birthday: "1990-01-02",
    address: "深圳市福田区",
  };
  assert.equal(
    buildAudioProfilePatch(
      contact,
      profile,
      defaultAudioProfileSelection(profile, contact),
    )?.phoneNumber,
    "13900000000",
  );
  const patch = buildAudioProfilePatch(contact, profile, {
    phoneNumber: true,
    birthday: true,
    idCard: false,
    address: true,
    bankAccount: false,
  });
  assert.equal(patch?.phoneNumber, "13800000000");
  assert.equal(patch?.birthday, "1990-01-02");
  assert.equal(patch?.address, "深圳市福田区");
  assert.equal(patch?.idCard, undefined);
  assert.equal(
    buildAudioProfilePatch(
      { ...contact, birthday: "1990-01-02" },
      { birthday: "1990-01-02" },
      {
        phoneNumber: false,
        birthday: true,
        idCard: false,
        address: false,
        bankAccount: false,
      },
    ),
    null,
  );
});
