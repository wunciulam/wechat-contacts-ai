export interface KachaRow {orderId:string;policyNumber:string;productName:string;status:string;applicant:string;insured:string;premium:string;coverage:string;effectiveDate:string;expiryDate:string;paymentYears:string;coveragePeriod:string;personGroup:string;}
export interface KachaData {rows:KachaRow[];total:number;filtered:number;exportTotal?:number;exportOnly?:number;}
export function parseKachaCsv(text:string):KachaData;
export function sanitizeKachaRows(rows:unknown):KachaRow[];
