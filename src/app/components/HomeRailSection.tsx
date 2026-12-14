import React, { useMemo } from "react";
import { NavLink } from "react-router-dom";
import { useTranslation } from "react-i18next";
import ClothingRailHero, { RailGarment } from "./ClothingRailHero/ClothingRailHero";
import { Product } from "../../lib/types/product";
import { normalizeProductImages } from "../../lib/normalizeProductImages";
import { collectionLabel } from "./product/archiveCardUtils";
import railCutouts from "../../lib/data/railCutouts.json";

const MAX_ON_RAIL = 7;

/** Upload path -> transparent cut-out, built by scripts/build-rail-cutouts.py */
const CUTOUTS: Record<string, string> = railCutouts;

function toGarment(product: Product): RailGarment | null {
  // The rail needs transparent cut-outs at a shared scale; raw uploads are JPGs on
  // studio backdrops, so products without a generated cut-out are left off the rail.
  const front = normalizeProductImages(product.productImages)[0];
  const cutout = front ? CUTOUTS[front] : undefined;
  if (!cutout) return null;
  const price = `$${Number(product.productPrice).toFixed(2)}`;
  return {
    id: product._id,
    name: product.productName.trim(),
    description: product.productDesc?.trim() || undefined,
    // No backImage: the second upload is a lifestyle photo, not the back of the shirt,
    // so the front cut-out is reused when the piece turns.
    image: cutout,
    tag: price,
    details: [collectionLabel(product.productCollection), price, product.productSize].filter(Boolean) as string[],
  };
}

export default function HomeRailSection({ products }: { products: Product[] }) {
  const { t } = useTranslation();

  const items = useMemo(
    () =>
      products
        .map(toGarment)
        .filter((g): g is RailGarment => g !== null)
        .slice(0, MAX_ON_RAIL),
    [products]
  );

  if (items.length < 2) return null;

  return (
    <ClothingRailHero
      id="rail"
      className="crh-home-section"
      items={items}
      eyebrow={t("home.rail.eyebrow")}
      heading={t("home.rail.title")}
      caption={t("home.rail.caption")}
      autoplay
      labels={{
        front: t("home.rail.front"),
        back: t("home.rail.back"),
        close: t("home.rail.close"),
        show: t("home.rail.show"),
      }}
      action={
        <NavLink
          to="/products"
          className="jr-btn-primary inline-flex items-center justify-center px-8 py-4 rounded-full font-headline font-bold text-xs tracking-[0.12em]"
        >
          {t("home.rail.cta")}
        </NavLink>
      }
    />
  );
}
