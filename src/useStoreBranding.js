import { useEffect, useState } from "react";
import { api } from "./api";

export const DEFAULT_BRAND = {
  brandName: "Blessing Clinic",
  logoUrl: "",
};

const LEGACY_BRAND_NAMES = new Set(["Naju Magic Shop", "Naju's Magic Shop"]);

export function useStoreBranding() {
  const [brand, setBrand] = useState(DEFAULT_BRAND);

  useEffect(() => {
    let active = true;
    api("/storefront/config")
      .then((result) => {
        if (!active) return;
        setBrand({
          brandName: LEGACY_BRAND_NAMES.has(result.brandName)
            ? DEFAULT_BRAND.brandName
            : result.brandName || DEFAULT_BRAND.brandName,
          logoUrl: result.logoUrl || "",
        });
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const title = document.title;
    const description = document.querySelector('meta[name="description"]');
    const previousDescription = description?.content;
    const icon = document.querySelector('link[rel="icon"]');
    const previousIcon = icon?.href;

    const shopPage = window.location.pathname.replace(/\/+$/, "") === "/products";
    document.title = shopPage
      ? `${brand.brandName} — Ayurvedic products`
      : `${brand.brandName} — Mindful care & Ayurveda`;
    if (description) {
      description.content = shopPage
        ? `Shop Ayurvedic products selected by ${brand.brandName}.`
        : `Mental wellness sessions and live classes from ${brand.brandName}.`;
    }
    if (icon && brand.logoUrl) icon.href = brand.logoUrl;

    return () => {
      document.title = title;
      if (description && previousDescription !== undefined) description.content = previousDescription;
      if (icon && previousIcon !== undefined) icon.href = previousIcon;
    };
  }, [brand.brandName, brand.logoUrl]);

  return [brand, setBrand];
}
