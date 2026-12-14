import { useState } from "react";
import { CartItem } from "../../lib/types/search";

const STORAGE_KEY = "cartData";

// A cart line is one product in one size. Older carts have no `size`
// field (the size was only encoded in `name`), so fall back to the name.
const lineKey = (item: CartItem) => `${item._id}|${item.size ?? item.name}`;
const sameLine = (a: CartItem, b: CartItem) => lineKey(a) === lineKey(b);

const loadCart = (): CartItem[] => {
  try {
    const json = localStorage.getItem(STORAGE_KEY);
    const parsed = json ? JSON.parse(json) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

const saveCart = (items: CartItem[]) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
};

const useBasket = () => {
  const [cartItems, setCartItems] = useState<CartItem[]>(loadCart);

  /** Adds `input.quantity` (default 1) of the line to the cart. */
  const onAdd = (input: CartItem) => {
    const addQty = input.quantity > 0 ? input.quantity : 1;
    setCartItems((prev) => {
      const exist = prev.find((item) => sameLine(item, input));
      const next = exist
        ? prev.map((item) =>
            sameLine(item, input)
              ? { ...item, quantity: item.quantity + addQty }
              : item
          )
        : [...prev, { ...input, quantity: addQty }];
      saveCart(next);
      return next;
    });
  };

  const onRemove = (input: CartItem) => {
    setCartItems((prev) => {
      const exist = prev.find((item) => sameLine(item, input));
      if (!exist) return prev;
      const next =
        exist.quantity <= 1
          ? prev.filter((item) => !sameLine(item, input))
          : prev.map((item) =>
              sameLine(item, input)
                ? { ...item, quantity: item.quantity - 1 }
                : item
            );
      saveCart(next);
      return next;
    });
  };

  const onDelete = (input: CartItem) => {
    setCartItems((prev) => {
      const next = prev.filter((item) => !sameLine(item, input));
      saveCart(next);
      return next;
    });
  };

  const onDeleteAll = () => {
    setCartItems([]);
    localStorage.removeItem(STORAGE_KEY);
  };

  return {
    cartItems,
    onAdd,
    onRemove,
    onDelete,
    onDeleteAll,
  };
};

export default useBasket;
