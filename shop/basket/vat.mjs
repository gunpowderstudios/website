// UK retail preview: prices in integer pence, inclusive of VAT.
// Book of Dungeon's provisional zero rating must be confirmed before live sales.
const provisionalZeroRated=new Set(['book-paper','book-hard']);
export const vatRate=id=>provisionalZeroRated.has(id)?0:20;
export function vatSummary(items,delivery){
  if(!Number.isSafeInteger(delivery)||delivery<0)throw new Error('Invalid delivery');
  let standardGoods=0,zeroGoods=0;
  for(const item of items){
    const gross=item.price*item.quantity;
    if(!Number.isSafeInteger(gross)||gross<0||!Number.isSafeInteger(item.quantity)||item.quantity<1)throw new Error('Invalid item');
    if(vatRate(item.id)===20)standardGoods+=gross;else zeroGoods+=gross;
  }
  const subtotal=standardGoods+zeroGoods;
  // Required UK delivery follows the goods' tax treatment; apportion mixed
  // orders by VAT-inclusive selling value, rounding to the nearest penny.
  const standardDelivery=subtotal?Math.round(delivery*standardGoods/subtotal):0;
  const zeroDelivery=delivery-standardDelivery;
  const goodsVat=Math.round(standardGoods/6);
  const deliveryVat=Math.round(standardDelivery/6);
  const vat=goodsVat+deliveryVat;
  const total=subtotal+delivery;
  return {standardGoods,zeroGoods,standardDelivery,zeroDelivery,goodsVat,deliveryVat,vat,total,net:total-vat};
}
