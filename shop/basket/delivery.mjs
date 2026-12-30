// UK retail delivery in integer pence; shared by the preview and the checkout Worker.
export const UK_DELIVERY_PENCE=399;
export const FREE_DELIVERY_THRESHOLD=5000;
export function deliveryPence(subtotal){
  if(!Number.isSafeInteger(subtotal)||subtotal<0)throw new Error('Invalid subtotal');
  return subtotal===0||subtotal>=FREE_DELIVERY_THRESHOLD?0:UK_DELIVERY_PENCE;
}
