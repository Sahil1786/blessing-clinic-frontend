import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Check,
  Heart,
  Leaf,
  Menu,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Moon,
  UserRound,
  X,
} from "lucide-react";
import { api } from "./api";
import AdminApp from "./AdminApp";
import AuthModal from "./components/AuthModal";
import AddressBookModal from "./components/AddressBookModal";
import CartDrawer from "./components/CartDrawer";
import CheckoutModal from "./components/CheckoutModal";
import OrdersModal from "./components/OrdersModal";
import ProductDetailModal from "./components/ProductDetailModal";
import ProductCard, { productCategories } from "./components/ProductCard";
import ClinicExperience from "./components/ClinicExperience";
import StoreLogo from "./components/StoreLogo";
import { useStoreBranding } from "./useStoreBranding";

function Storefront({ shopPage }) {
  const [brand] = useStoreBranding();
  const [products, setProducts] = useState([]);
  const [productsLoading, setProductsLoading] = useState(true);
  const [popularProducts, setPopularProducts] = useState([]);
  const [popularLoading, setPopularLoading] = useState(true);
  const [popularError, setPopularError] = useState("");
  const [apiOnline, setApiOnline] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [user, setUser] = useState(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [sessionExpiresAt, setSessionExpiresAt] = useState(null);
  const [cart, setCart] = useState([]);
  const [cartSummary, setCartSummary] = useState(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [checkout, setCheckout] = useState(null);
  const [detailProduct, setDetailProduct] = useState(null);
  const [ordersOpen, setOrdersOpen] = useState(false);
  const [bookingsOpen, setBookingsOpen] = useState(false);
  const [clinicBookingsLink, setClinicBookingsLink] = useState(() =>
    new URLSearchParams(window.location.search).get("clinicBookings") === "1"
  );
  const [pendingAction, setPendingAction] = useState(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("Everything");
  const [busyProductId, setBusyProductId] = useState("");
  const [toast, setToast] = useState("");
  const [payments, setPayments] = useState({ cod: true, razorpay: false });
  const [addressBookOpen, setAddressBookOpen] = useState(false);
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem("blessing-theme") || "light";
    } catch {
      return "light";
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem("blessing-theme", theme);
    } catch {
      setToast("Theme preference will reset when you close this tab.");
    }
  }, [theme]);

  const loadProducts = useCallback(async (silent = false) => {
    if (!silent) setProductsLoading(true);
    setLoadError("");
    try {
      const result = await api("/user/products");
      setProducts(result.products || []);
      setApiOnline(true);
    } catch (error) {
      setLoadError(error.message);
      setApiOnline(false);
    } finally {
      if (!silent) setProductsLoading(false);
    }
  }, []);

  const loadPopularProducts = useCallback(async () => {
    setPopularError("");
    try {
      const result = await api("/user/products/popular");
      setPopularProducts(result.products || []);
    } catch (error) {
      setPopularError(error.message);
    } finally {
      setPopularLoading(false);
    }
  }, []);

  const loadCart = useCallback(async () => {
    const result = await api("/user/cart");
    setCart(result.cartItems || []);
    setCartSummary(result.summary || null);
    return result;
  }, []);

  useEffect(() => {
    loadProducts();
    loadPopularProducts();
    api("/storefront/config")
      .then((result) => setPayments(result.payments || { cod: true, razorpay: false }))
      .catch(() => setPayments({ cod: true, razorpay: false }));
    api("/auth/me")
      .then((result) => {
        setUser(result.user);
        setSessionExpiresAt(result.expiresAt);
        return api("/user/cart");
      })
      .then((result) => {
        setCart(result.cartItems || []);
        setCartSummary(result.summary || null);
      })
      .catch((error) => {
        setUser(null);
        setSessionExpiresAt(null);
        setCart([]);
        setCartSummary(null);
        if (error.status === 403 && error.message.toLowerCase().includes("admin")) {
          api("/auth/logout", { method: "POST", body: {} })
            .then(() => setToast("Admin accounts must sign in through the admin dashboard."))
            .catch(() => setToast("Admin account detected. Sign out, then use the admin dashboard."));
        }
      })
      .finally(() => setAuthChecked(true));
  }, [loadPopularProducts, loadProducts]);

  useEffect(() => {
    if (!authChecked || !clinicBookingsLink) return;
    setBookingsOpen(true);
    if (!user) setAuthOpen(true);
    setClinicBookingsLink(false);
    const url = new URL(window.location.href);
    url.searchParams.delete("clinicBookings");
    window.history.replaceState(window.history.state, "", `${url.pathname}${url.search}${url.hash}`);
  }, [authChecked, clinicBookingsLink, user]);

  useEffect(() => {
    const refreshCatalog = () => {
      if (document.visibilityState !== "visible") return;
      loadProducts(true);
    };
    const refreshVisibleStorefront = () => {
      refreshCatalog();
      loadPopularProducts();
    };
    const interval = window.setInterval(refreshCatalog, 20000);
    window.addEventListener("focus", refreshVisibleStorefront);
    document.addEventListener("visibilitychange", refreshVisibleStorefront);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshVisibleStorefront);
      document.removeEventListener("visibilitychange", refreshVisibleStorefront);
    };
  }, [loadPopularProducts, loadProducts]);

  useEffect(() => {
    if (!user || !sessionExpiresAt) return undefined;
    const timer = window.setTimeout(() => {
      setUser(null);
      setSessionExpiresAt(null);
      setCart([]);
      setCartSummary(null);
      setOrdersOpen(false);
      setBookingsOpen(false);
      setCheckout(null);
      setCartOpen(false);
      setAddressBookOpen(false);
      setPendingAction(null);
      setToast("Your 7-day session expired. Please sign in again.");
    }, Math.max(0, sessionExpiresAt - Date.now()));
    return () => window.clearTimeout(timer);
  }, [sessionExpiresAt, user]);

  useEffect(() => {
    if (!toast) return undefined;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const categories = useMemo(() => {
    const unique = [...new Set(products.flatMap(productCategories))];
    return ["Everything", ...unique];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    return products.filter((product) => {
      const productCategoryNames = productCategories(product);
      const matchesCategory = category === "Everything" || productCategoryNames.includes(category);
      const matchesQuery = !normalizedQuery ||
        `${product.name} ${product.description || ""} ${productCategoryNames.join(" ")}`
          .toLowerCase()
          .includes(normalizedQuery);
      return matchesCategory && matchesQuery;
    });
  }, [category, products, query]);

  const bagCount = cart.reduce((total, item) => total + item.quantity, 0);

  async function addItem(productOrId) {
    const product = typeof productOrId === "string"
      ? products.find((item) => item.id === productOrId) ||
        cart.find((item) => item.productId === productOrId)?.product
      : productOrId;
    if (!product) return;
    if (!user) {
      setPendingAction({ type: "add", product });
      setCartOpen(false);
      setAuthOpen(true);
      return;
    }

    setBusyProductId(product.id);
    try {
      await api("/user/cart", { method: "POST", body: { productId: product.id, quantity: 1 } });
      await loadCart();
      setToast(`${product.name} added to your bag.`);
    } catch (error) {
      setToast(error.message);
    } finally {
      setBusyProductId("");
    }
  }

  function buyNow(product) {
    if (!user) {
      setPendingAction({ type: "buy", product });
      setAuthOpen(true);
      return;
    }
    setCheckout({ mode: "DIRECT", product, quantity: 1 });
  }

  async function removeItem(productId) {
    setBusyProductId(productId);
    try {
      await api(`/user/cart/${productId}`, { method: "DELETE" });
      await loadCart();
    } catch (error) {
      setToast(error.message);
    } finally {
      setBusyProductId("");
    }
  }

  async function changeQuantity(productId, quantity) {
    if (!Number.isSafeInteger(quantity) || quantity < 1) return;
    setBusyProductId(productId);
    try {
      await api(`/user/cart/${productId}`, { method: "PATCH", body: { quantity } });
      await loadCart();
    } catch (error) {
      setToast(error.message);
    } finally {
      setBusyProductId("");
    }
  }

  async function authenticated(result) {
    setUser(result.user);
    setSessionExpiresAt(result.expiresAt);
    setAuthOpen(false);
    const nextAction = pendingAction;
    setPendingAction(null);
    try {
      await loadCart();
    } catch (error) {
      setToast(error.message);
    }
    if (nextAction?.type === "add") await addItem(nextAction.product);
    if (nextAction?.type === "buy") {
      setCheckout({ mode: "DIRECT", product: nextAction.product, quantity: 1 });
    }
    if (nextAction?.type === "checkout") setCheckout({ mode: "CART" });
    if (nextAction?.type === "orders") setOrdersOpen(true);
  }

  function checkoutCart() {
    setCartOpen(false);
    if (!user) {
      setPendingAction({ type: "checkout" });
      setAuthOpen(true);
      return;
    }
    setCheckout({ mode: "CART" });
  }

  function openOrders() {
    if (!user) {
      setPendingAction({ type: "orders" });
      setAuthOpen(true);
      return;
    }
    setOrdersOpen(true);
  }

  async function signOut() {
    try {
      await api("/auth/logout", { method: "POST", body: {} });
    } catch {
      setToast("Could not sign out. Please check your connection and try again.");
      return;
    }
    setUser(null);
    setSessionExpiresAt(null);
    setCart([]);
    setCartSummary(null);
    setOrdersOpen(false);
    setBookingsOpen(false);
    setCheckout(null);
    setCartOpen(false);
    setAddressBookOpen(false);
    setPendingAction(null);
    setToast("You’ve been signed out.");
  }

  function scrollToCollection() {
    document.getElementById("collection")?.scrollIntoView({ behavior: "smooth" });
  }

  if (productsLoading) {
    return (
      <div className={`magic-loading-screen ${theme === "dark" ? "magic-loading-dark" : "magic-loading-light"}`}>
        <div className="magic-loader" role="status" aria-live="polite">
          <div className="magic-loader__sigil" aria-hidden="true">
            <span className="magic-loader__ring magic-loader__ring-one" />
            <span className="magic-loader__ring magic-loader__ring-two" />
            <span className="magic-loader__ring magic-loader__ring-three" />
            <span className="magic-loader__core"><Leaf size={18} /></span>
          </div>
          <p className="magic-loader__brand">{brand.brandName}</p>
          <p className="magic-loader__caption">Making space for a little more balance…</p>
          <span className="sr-only">Loading Blessing Clinic</span>
        </div>
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-canvas text-ink clinic-theme ${theme === "dark" ? "clinic-dark" : "clinic-light"}`} data-theme={theme}>
      <div className="announcement-bar">
        <Heart size={13} />
        <span>Care for your mind, body, and everyday wellbeing</span>
        <span className="announcement-divider">·</span>
        <span>Ayurvedic products delivered to your door</span>
      </div>

      <header className="sticky top-0 z-30 border-b border-line/80 bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex h-[76px] max-w-[1440px] items-center justify-between px-5 sm:px-8 lg:px-12">
          <a href="/" className="brand-mark" aria-label={`${brand.brandName} home`}>
            <StoreLogo logoUrl={brand.logoUrl} className={`brand-symbol ${brand.logoUrl ? "brand-symbol-logo" : ""}`} />
            <span className="leading-none">
              <span className="block font-display text-[17px] font-bold tracking-[-.07em]">{brand.brandName}</span>
              <span className="mt-1 block text-[8px] font-semibold uppercase tracking-[.24em] text-muted">mindful care &amp; Ayurveda</span>
            </span>
          </a>
          <nav className="hidden items-center gap-8 md:flex">
            <a className="nav-link" href={shopPage ? "/#clinic" : "#clinic"}>Sessions &amp; classes</a>
            <a className={`nav-link ${shopPage ? "nav-link-current" : ""}`} href="/products">Ayurvedic products</a>
            <button type="button" className="nav-link" onClick={openOrders}>Your orders</button>
          </nav>
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden items-center gap-2 rounded-full bg-white px-3 py-1.5 sm:flex">
              <span className={`h-1.5 w-1.5 rounded-full ${apiOnline ? "bg-emerald-500" : apiOnline === false ? "bg-rose-500" : "bg-amber-400"}`} />
              <span className="text-[10px] font-semibold uppercase tracking-[.12em] text-muted">{apiOnline ? "Clinic live" : apiOnline === false ? "Clinic offline" : "Connecting"}</span>
            </div>
            {user ? (
              <div className="group relative">
                <button type="button" className="icon-button" aria-label="Account menu"><UserRound size={18} /></button>
                <div className="invisible absolute right-0 top-full z-40 w-48 translate-y-2 rounded-2xl border border-line bg-white p-2 opacity-0 shadow-card transition group-hover:visible group-hover:translate-y-1 group-hover:opacity-100 group-focus-within:visible group-focus-within:translate-y-1 group-focus-within:opacity-100">
                  <p className="truncate px-3 py-2 text-xs text-muted">Hi, {user.name}</p>
                  <button type="button" className="account-menu-item" onClick={openOrders}>Your orders</button>
                  <button type="button" className="account-menu-item" onClick={() => setBookingsOpen(true)}>My sessions &amp; classes</button>
                  <button type="button" className="account-menu-item" onClick={() => setAddressBookOpen(true)}>Saved details & addresses</button>
                  <button type="button" className="account-menu-item text-rose-700" onClick={signOut}>Sign out</button>
                </div>
              </div>
            ) : (
              <>
                <button type="button" className="hidden rounded-full px-4 py-2 text-xs font-semibold text-ink transition hover:bg-white sm:block" onClick={() => setAuthOpen(true)}>Sign in</button>
                <button type="button" className="icon-button sm:hidden" onClick={() => setAuthOpen(true)} aria-label="Sign in"><UserRound size={18} /></button>
              </>
            )}
            <button type="button" className="icon-button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`} title={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}>
              {theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button type="button" className="icon-button relative" onClick={() => setCartOpen(true)} aria-label={`Open bag, ${bagCount} items`}>
              <ShoppingBag size={18} />
              {bagCount > 0 && <span className="bag-count">{bagCount}</span>}
            </button>
            <a className="icon-button md:hidden" href={shopPage ? "/#clinic" : "/products"} aria-label={shopPage ? "Explore clinic services" : "Browse Ayurvedic products"}><Menu size={19} /></a>
          </div>
        </div>
      </header>

     <main className="overflow-x-clip">
  {/* CLINIC HERO — Asymmetric Split Editorial */}
  {!shopPage && (
    <section className="mx-auto max-w-[1440px] px-5 pb-10 pt-6 sm:px-8 lg:px-12 lg:pt-12">
      <div className="grid items-center gap-10 rounded-[2.25rem] border border-line bg-[#f6f4ee] p-6 sm:p-10 lg:grid-cols-[1.05fr_.95fr] lg:gap-14 lg:p-14">
        {/* Left Copy */}
        <div className="flex flex-col items-start">
          <span className="inline-flex items-center gap-2.5 rounded-full border border-leaf/20 bg-white/80 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-leaf" />
            A calmer way to care for yourself
          </span>

          <h1 className="mt-6 font-display text-5xl font-semibold leading-[0.98] tracking-[-0.05em] text-[#1d2720] sm:text-6xl lg:text-[4.5rem]">
            Find your{" "}
            <span className="block font-normal italic text-leaf">balance.</span>
          </h1>

          <p className="mt-6 max-w-lg text-base leading-7 text-muted">
            Thoughtful mental wellness support, live learning, and Ayurvedic care
            for the everyday journey toward feeling well.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              className="inline-flex items-center gap-2.5 rounded-full bg-leaf px-7 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:-translate-y-0.5 hover:opacity-95"
              onClick={() =>
                document
                  .getElementById("clinic")
                  ?.scrollIntoView({ behavior: "smooth" })
              }
            >
              Explore sessions &amp; classes
              <ArrowRight size={16} />
            </button>

            <a
              href="#our-way"
              className="inline-flex items-center gap-2 rounded-full border border-line bg-white/70 px-5 py-3.5 text-sm font-medium text-[#1d2720] transition hover:bg-white"
            >
              Our approach
              <ArrowDown size={15} className="text-leaf" />
            </a>
          </div>

          <div className="mt-12 flex w-full flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-[11px] font-medium uppercase tracking-[0.16em] text-muted">
            <span>Wellness · Community · Ayurveda</span>
            <span className="hidden sm:inline">
              Small steps make space for change
            </span>
          </div>
        </div>

        {/* Right Arched Image + Floating Glass Note */}
        <div className="relative mx-auto w-full max-w-xl lg:max-w-none">
          <div className="overflow-hidden rounded-t-[10rem] rounded-b-[2rem] border border-line bg-[#e7e4da] shadow-sm">
            <img
              className="h-[380px] w-full object-cover sm:h-[460px] lg:h-[520px]"
              src="https://images.unsplash.com/photo-1506126613408-eca07ce68773?auto=format&fit=crop&w=2200&q=85"
              alt="A peaceful moment of meditation in nature"
              loading="eager"
            />
          </div>

          <div className="mt-4 flex items-center gap-3.5 rounded-2xl border border-line bg-white/90 p-4 shadow-lg backdrop-blur-md sm:absolute sm:bottom-6 sm:left-6 sm:mt-0 sm:max-w-xs">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#eff1e9] text-leaf">
              <Heart size={20} />
            </span>
            <p className="text-xs leading-5 text-[#1d2720]">
              <strong className="block font-semibold">Care at your pace.</strong>
              <span className="text-muted">Support without judgment.</span>
            </p>
          </div>
        </div>
      </div>
    </section>
  )}

  {!shopPage && (
    <ClinicExperience
      user={user}
      payments={payments}
      onSignIn={() => setAuthOpen(true)}
      bookingsOpen={bookingsOpen}
      onOpenBookings={() => setBookingsOpen(true)}
      onCloseBookings={() => setBookingsOpen(false)}
      onToast={setToast}
    />
  )}

  {/* SHOP INTRO — Apothecary Editorial Banner */}
  {shopPage && (
    <section className="mx-auto max-w-[1440px] px-5 pt-8 sm:px-8 lg:px-12 lg:pt-12">
      <div className="grid gap-8 rounded-[2.25rem] border border-line bg-[#f6f4ee] p-7 sm:p-10 lg:grid-cols-[1.2fr_.8fr] lg:items-end lg:p-14">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-leaf/20 bg-white/80 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
            Blessing Clinic · Ayurvedic Care
          </span>
          <h1 className="mt-5 max-w-3xl font-display text-5xl font-semibold leading-[1.02] tracking-[-0.05em] text-[#1d2720] sm:text-6xl lg:text-7xl">
            Everyday care,{" "}
            <em className="font-normal italic text-leaf">rooted in nature.</em>
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-7 text-muted sm:text-base">
            Explore our Ayurvedic products, selected to support thoughtful daily
            rituals. Find the details you need before choosing what feels right
            for you.
          </p>
          <a
            className="mt-7 inline-flex items-center gap-2 rounded-full border border-line bg-white px-5 py-2.5 text-xs font-semibold text-[#1d2720] transition hover:border-leaf/40 hover:text-leaf"
            href="/#clinic"
          >
            <ArrowDown size={14} /> Explore sessions &amp; live classes
          </a>
        </div>

        {/* Minimalist Ritual Notes Card */}
        <div className="rounded-3xl border border-line bg-white/85 p-6 backdrop-blur-sm">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
            Selected with intention
          </p>
          <ul className="mt-4 space-y-3.5 text-sm text-[#1d2720]">
            <li className="flex items-start gap-3 border-b border-line/70 pb-3">
              <Leaf size={16} className="mt-0.5 shrink-0 text-leaf" />
              <span>Full ingredients and usage directions on every item.</span>
            </li>
            <li className="flex items-start gap-3 border-b border-line/70 pb-3">
              <ShieldCheck size={16} className="mt-0.5 shrink-0 text-leaf" />
              <span>Curated by practitioners for gentle daily routines.</span>
            </li>
            <li className="flex items-start gap-3">
              <Heart size={16} className="mt-0.5 shrink-0 text-leaf" />
              <span>Thoughtful support alongside clinic care.</span>
            </li>
          </ul>
        </div>
      </div>
    </section>
  )}

  {/* POPULAR PRODUCTS */}
  {shopPage && (
    <section
      className="mx-auto max-w-[1440px] px-5 pt-14 sm:px-8 lg:px-12 lg:pt-16"
      aria-labelledby="popular-title"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-line pb-6 sm:flex-row sm:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
            Thoughtful Ayurvedic Care
          </span>
          <h2
            id="popular-title"
            className="mt-2 font-display text-3xl font-semibold tracking-[-0.04em] text-[#1d2720] sm:text-4xl"
          >
            Loved by our community.
          </h2>
          <p className="mt-1.5 text-sm text-muted">
            Explore the products customers return to.
          </p>
        </div>

        <button
          type="button"
          className="inline-flex items-center gap-2 self-start rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-leaf transition hover:border-leaf/40 sm:self-auto"
          onClick={scrollToCollection}
        >
          Shop Ayurvedic products <ArrowRight size={14} />
        </button>
      </div>

      {popularLoading ? (
        <div className="grid grid-cols-2 gap-4 pt-7 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="skeleton-card rounded-3xl" />
          ))}
        </div>
      ) : popularError ? (
        <p className="py-8 text-sm text-rose-700" role="status">
          Popular picks could not be loaded: {popularError}
        </p>
      ) : popularProducts.length ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 pt-7 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
          {popularProducts.slice(0, 4).map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              index={index}
              busy={busyProductId === product.id}
              onAdd={addItem}
              onBuy={buyNow}
              onView={setDetailProduct}
            />
          ))}
        </div>
      ) : (
        <p className="py-8 text-sm text-muted">
          Community favourites will appear here as orders come in. Explore the
          Ayurvedic collection below.
        </p>
      )}
    </section>
  )}

  {/* COLLECTION CATALOG */}
  {shopPage && (
    <section
      id="collection"
      className="mx-auto max-w-[1440px] scroll-mt-24 px-5 pb-24 pt-16 sm:px-8 lg:px-12 lg:pt-20"
    >
      <div className="flex flex-col justify-between gap-7 md:flex-row md:items-end">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
            The Ayurvedic Shop
          </span>
          <h2 className="mt-2.5 font-display text-4xl font-semibold tracking-[-0.04em] text-[#1d2720] sm:text-5xl">
            Care, chosen with intention.
          </h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-muted">
            Browse Ayurvedic products selected by Blessing Clinic. Read each
            product&apos;s ingredients and directions before use.
          </p>
        </div>

        {/* Pill Search Bar */}
        <label className="flex w-full max-w-sm items-center gap-3 rounded-full border border-line bg-white px-4 py-2.5 shadow-sm transition focus-within:border-leaf">
          <Search size={17} className="shrink-0 text-muted" />
          <input
            aria-label="Search products"
            className="w-full bg-transparent text-sm text-[#1d2720] placeholder:text-muted focus:outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search Ayurvedic products"
          />
          {query ? (
            <button
              type="button"
              onClick={() => setQuery("")}
              aria-label="Clear search"
              className="rounded-full p-1 text-muted hover:bg-[#eff1e9] hover:text-[#1d2720]"
            >
              <X size={14} />
            </button>
          ) : (
            <kbd className="rounded-md border border-line bg-[#f6f4ee] px-1.5 py-0.5 text-[10px] font-medium text-muted">
              ⌘ K
            </kbd>
          )}
        </label>
      </div>

      {/* Category Filter Toolbar */}
      <div className="mt-9 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-line bg-[#f6f4ee]/70 p-3 sm:px-4">
        <div className="flex flex-wrap gap-2">
          {categories.map((item) => {
            const active = category === item;
            return (
              <button
                key={item}
                type="button"
                className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-leaf text-white shadow-sm"
                    : "border border-line bg-white text-[#1d2720] hover:border-leaf/40"
                }`}
                onClick={() => setCategory(item)}
              >
                {item}
              </button>
            );
          })}
        </div>
        <span className="px-2 text-xs font-medium text-muted">
          {filteredProducts.length}{" "}
          {filteredProducts.length === 1 ? "product" : "products"} available
        </span>
      </div>

      {loadError && (
        <div className="mt-8 flex flex-col gap-4 rounded-3xl border border-rose-200 bg-rose-50/90 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold text-rose-900">
              We couldn’t reach your store.
            </p>
            <p className="mt-1 text-sm text-rose-800">{loadError}</p>
            <p className="mt-1 text-xs text-rose-700">
              Start the backend with <code>npm start</code>, then check its port
              in the Vite proxy settings.
            </p>
          </div>
          <button
            type="button"
            className="shrink-0 rounded-full border border-rose-300 bg-white px-5 py-2 text-xs font-semibold text-rose-900 transition hover:bg-rose-100"
            onClick={loadProducts}
          >
            Try again
          </button>
        </div>
      )}

      {productsLoading ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-9 pt-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className="skeleton-card rounded-3xl" />
          ))}
        </div>
      ) : !loadError && filteredProducts.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 pt-8 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
          {filteredProducts.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              index={index}
              busy={busyProductId === product.id}
              onAdd={addItem}
              onBuy={buyNow}
              onView={setDetailProduct}
            />
          ))}
        </div>
      ) : !loadError ? (
        <div className="my-10 rounded-3xl border border-dashed border-line bg-[#f6f4ee]/60 px-6 py-16 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line bg-white text-leaf">
            <Search size={20} />
          </div>
          <h3 className="mt-5 font-display text-xl font-semibold text-[#1d2720]">
            Nothing here just yet.
          </h3>
          <p className="mt-2 text-sm text-muted">
            {query
              ? "Try another search or clear your filters."
              : "Products will appear here as soon as they’re added to your store."}
          </p>
          {(query || category !== "Everything") && (
            <button
              type="button"
              className="mt-6 rounded-full border border-line bg-white px-5 py-2.5 text-xs font-semibold text-[#1d2720] transition hover:border-leaf"
              onClick={() => {
                setQuery("");
                setCategory("Everything");
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : null}

      <div className="mt-14 flex items-center justify-center gap-3 text-[11px] font-medium uppercase tracking-[0.2em] text-muted">
        <span className="h-px w-10 bg-line" />
        Carefully selected by Blessing Clinic
        <span className="h-px w-10 bg-line" />
      </div>
    </section>
  )}

  {/* OUR APPROACH — Numbered Editorial Cards */}
  {!shopPage && (
    <section
      id="our-way"
      className="border-y border-line bg-[#eff1e9]/75 py-16 lg:py-24"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-leaf">
              Our Approach
            </span>
            <h2 className="mt-3 font-display text-4xl font-semibold leading-[1.06] tracking-[-0.04em] text-[#1d2720] sm:text-5xl">
              Wellbeing is{" "}
              <span className="italic font-normal text-leaf">personal.</span>
            </h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-muted">
            A calm space designed around steady progress, respectful guidance,
            and practical daily rituals.
          </p>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {[
            {
              step: "01",
              icon: Heart,
              title: "Meet yourself where you are",
              text: "Take the next step at a pace that feels right for you.",
            },
            {
              step: "02",
              icon: ShieldCheck,
              title: "Care with respect",
              text: "Your wellbeing deserves patience, privacy, and understanding.",
            },
            {
              step: "03",
              icon: Leaf,
              title: "Whole-person support",
              text: "Explore sessions, classes, and Ayurvedic products in one place.",
            },
          ].map(({ step, icon: Icon, title, text }) => (
            <article
              key={title}
              className="group flex flex-col justify-between rounded-3xl border border-line bg-white p-7 transition hover:-translate-y-0.5 hover:border-leaf/35 hover:shadow-sm"
            >
              <div className="flex items-center justify-between">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eff1e9] text-leaf transition group-hover:bg-leaf group-hover:text-white">
                  <Icon size={20} strokeWidth={1.6} />
                </span>
                <span className="font-display text-sm font-medium text-muted">
                  {step}
                </span>
              </div>
              <div className="mt-8">
                <h3 className="text-base font-semibold text-[#1d2720]">
                  {title}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted">{text}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )}

  {/* BOTTOM SANCTUARY CTA */}
  {!shopPage && (
    <section className="mx-auto max-w-[1440px] px-5 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="relative overflow-hidden rounded-[2.25rem] bg-[#1d2a22] p-8 sm:p-12 lg:p-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-leaf/25 blur-3xl"
        />
        <div className="relative flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-white/75">
              Take the first step
            </span>
            <h2 className="mt-4 font-display text-3xl font-semibold tracking-[-0.04em] text-white sm:text-5xl">
              Make room for{" "}
              <span className="font-normal italic text-[#b9d1be]">
                wellbeing.
              </span>
            </h2>
            <p className="mt-4 text-sm leading-6 text-white/70 sm:text-base">
              Request a private session, join a live class, or find Ayurvedic
              care for your routine.
            </p>
          </div>

          <button
            type="button"
            className="inline-flex shrink-0 items-center justify-center gap-2.5 self-start rounded-full bg-[#f6f4ee] px-7 py-4 text-sm font-semibold text-[#1d2720] transition hover:-translate-y-0.5 hover:bg-white lg:self-center"
            onClick={() =>
              document
                .getElementById("clinic")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Explore clinic services
            <ArrowUpRight size={16} />
          </button>
        </div>
      </div>
    </section>
  )}
</main>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-4 px-5 py-7 text-xs text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
          <a href="/" className="font-display text-sm font-bold tracking-[-.06em] text-ink">{brand.brandName}<span className="text-leaf"> ♥</span></a>
          <p>{shopPage ? "Shop Ayurvedic products, selected with care." : "Mindful care and Ayurvedic products, with you in mind."}</p>
          <div className="flex items-center gap-4"><a href="/admin" className="font-semibold text-leaf hover:underline">Clinic admin sign in</a><span>© {new Date().getFullYear()} {brand.brandName}</span></div>
        </div>
      </footer>

      <div className="mobile-shop-bar md:hidden">
        {shopPage
          ? <a href="#collection" className="button-primary flex-1">Shop Ayurvedic products <ArrowRight size={16} /></a>
          : <a href="/products" className="button-primary flex-1">Explore Ayurvedic products <ArrowRight size={16} /></a>}
        <button type="button" className="icon-button" onClick={() => setCartOpen(true)} aria-label="Open bag"><ShoppingBag size={18} />{bagCount > 0 && <span className="bag-count">{bagCount}</span>}</button>
      </div>

      <CartDrawer
        open={cartOpen}
        onClose={() => setCartOpen(false)}
        cart={cart}
        summary={cartSummary}
        user={user}
        busyProductId={busyProductId}
        onAdd={addItem}
        onQuantityChange={changeQuantity}
        onRemove={removeItem}
        onSignIn={() => { setCartOpen(false); setAuthOpen(true); }}
        onCheckout={checkoutCart}
      />
      {authOpen && <AuthModal onClose={() => { setAuthOpen(false); setPendingAction(null); }} onAuthenticated={authenticated} />}
      {detailProduct && <ProductDetailModal product={detailProduct} onClose={() => setDetailProduct(null)} onAdd={(product) => { setDetailProduct(null); addItem(product); }} onBuy={(product) => { setDetailProduct(null); buyNow(product); }} />}
      {addressBookOpen && user && <AddressBookModal user={user} onUserUpdated={setUser} onClose={() => setAddressBookOpen(false)} />}
      {checkout && (
        <CheckoutModal
          user={user}
          mode={checkout.mode}
          product={checkout.product}
          quantity={checkout.quantity}
          payments={payments}
          brandName={brand.brandName}
          logoUrl={brand.logoUrl}
          onClose={() => setCheckout(null)}
          onPlaced={async () => {
            if (checkout.mode === "CART") {
              await loadCart().catch(() => {
                setCart([]);
                setCartSummary(null);
              });
            }
            await loadProducts();
          }}
        />
      )}
      {ordersOpen && <OrdersModal onClose={() => setOrdersOpen(false)} onCancelled={() => { loadCart().catch(() => {}); loadProducts(); }} />}
      {toast && (
        <div className="toast-message" role="status">
          <Check size={16} /> <span>{toast}</span>
          <button type="button" onClick={() => setToast("")} aria-label="Dismiss message"><X size={15} /></button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  if (window.location.pathname.startsWith("/admin")) return <AdminApp />;
  return <Storefront shopPage={window.location.pathname.replace(/\/+$/, "") === "/products"} />;
}
