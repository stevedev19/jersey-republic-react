export interface CartItem {
  _id: string;
  quantity: number;
  name: string;
  price: number;
  image: string;
  /** Selected size, e.g. "M". */
  size?: string;
}