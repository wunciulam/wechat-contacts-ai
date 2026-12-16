import { buildRenewalReminder } from "../services/renewalReminder";
import { nextPayment, today, type reminderItems } from "../services/renewal";
import { formatMoney, policyCurrency } from "./PolicyPaymentSummary";

// Workbench and policy queue must agree on the recipient, estimate and masked account.
export function reminderText(item: ReturnType<typeof reminderItems>[number], name?: string) {
  const { policy, type, date, estimated } = item;
  const amount = formatMoney(type === "renewal" ? policy.premium : item.amount, policyCurrency(policy));
  return buildRenewalReminder({
    contactName: name || policy.applicant || policy.insured || "",
    productName: policy.productName, type, date, today: today(), estimated,
    amountText: amount === "待补充" ? "" : amount,
    reference: type === "payment" && Boolean(nextPayment(policy)?.amountReference),
    bank: policy.paymentBank, account: policy.paymentAccount,
  });
}
