// Keep versioned checkout-time terms available for payment verification and email replay.
export const RETAIL_TERMS_VERSION='uk_retail_2026_12_31_v2';
export const RETAIL_DELIVERY_NOTE='Free UK delivery on all orders. Allow 2–5 working days.';
export const RETAIL_TERMS_SECTIONS=[
  ['Who we are','Gunpowder Studios Ltd, company number 11961488, VAT registration GB327677077. Registered office: Foresters Hall, 25–27 Westow Street, Upper Norwood, London SE19 3RY, United Kingdom. Email: info@gunpowderstudios.co.uk.'],
  ['Ordering and payment','These terms apply to UK retail purchases of physical games and books made directly on our website. Wholesale, Amazon and Etsy orders have their own arrangements. Prices are in pounds sterling and include any applicable VAT. Add products to your basket, review and correct quantities, then continue to Stripe to enter your details and pay. The order is placed when you complete payment. We confirm payment by email. Orders are made in English.'],
  ['Delivery','Standard UK delivery is free on all orders, including print-on-demand books. Allow 2–5 working days from payment for delivery. We currently deliver to UK addresses only. If we cannot fulfil an order or there is a delay, we will contact you to discuss your options, including a refund where appropriate.'],
  ['Cancelling an order','For ordinary physical goods, you may cancel without giving a reason up to 14 days after delivery (or after the last item arrives if an order is delivered in parts). Tell us clearly that you wish to cancel, by emailing info@gunpowderstudios.co.uk or writing to our registered office. You may use the form below, but do not have to. You can also tell us before delivery.'],
  ['Returning unwanted goods','Please email us for the correct UK returns address; do not send parcels to our registered office. Send the goods back within 14 days after notifying us of cancellation. You pay the direct return postage for change-of-mind returns. You may inspect goods as you would in a shop; we may make a lawful deduction for loss of value caused by handling beyond what is necessary to inspect them.'],
  ['Refunds','We refund eligible cancelled purchases using the original payment method, without a refund fee, within 14 days of receiving the returned goods or evidence that they have been sent back, whichever comes first. If the goods have not been dispatched, we refund within 14 days of your cancellation notice. Standard delivery was free.'],
  ['Faulty, damaged or incorrect goods','Contact us if goods are faulty, damaged, incorrect or not as described. We will arrange the appropriate remedy under your statutory rights and cover necessary return postage. Nothing in these terms restricts your statutory consumer rights, including your right to reject qualifying faulty goods within 30 days.'],
  ['Optional cancellation form','Email to info@gunpowderstudios.co.uk (or post to the registered office): I wish to cancel my contract for the following goods: _____. Order reference: _____. Date ordered: _____. Date received: _____. Customer name: _____. Customer address: _____. Date of notice: _____. Signature (on paper only): _____.']
];
export const RETAIL_TERMS_TEXT=RETAIL_TERMS_SECTIONS.map(([title,body])=>title+'\n'+body).join('\n\n');

// Retain earlier checkout-time wording for any historical order.
export function retailTermsText(version){
  if(version===RETAIL_TERMS_VERSION)return RETAIL_TERMS_TEXT;
  if(version==='uk_retail_2026_12_31')return RETAIL_TERMS_TEXT.replaceAll('2–5 working days','7–10 working days');
  return null;
}
