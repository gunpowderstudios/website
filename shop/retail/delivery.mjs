// UK retail delivery is free for every order. Sandbox and wholesale are unchanged.
export const RETAIL_DELIVERY_POLICY='uk_free_v1';
export function retailDeliveryPence(subtotal){
  if(!Number.isSafeInteger(subtotal)||subtotal<0)throw new Error('Invalid subtotal');
  return 0;
}
