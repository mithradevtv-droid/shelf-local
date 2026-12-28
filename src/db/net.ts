// Net sales = sold minus returns. An exchange keeps the sale, so it is not subtracted.
export const reducesSale = (kind: string) => kind !== "exchange";
