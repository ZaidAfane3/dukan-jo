"use client";

import { Skeleton } from "./Skeleton";
import { QTY_DIGITS, StockChoice } from "./StockChoice";
import { useContext, useEffect, useRef, useState } from "react";
import { content } from "./content";
import { usePrefs } from "./Prefs";
import { useKind } from "./store/memory";
import { KindFailed } from "./store/words";
import { setupProductNow, setupProductSaver } from "./setupProduct";
import { useChanged, useLeaveGuard } from "./leaveGuard";
import { Tilt } from "./ui";
import { latin } from "./digits";
import { cleanLine, cleanLines, cleanMoney, imageRules, mostBytes, uploadProblemFor, visibleLength } from "./safe";
import { ACCOUNT_LIMITS } from "./safeAccount";
import { pickPicture, pictureWaitWords } from "./designer/image";
import { ImageCropper } from "./ImageCropper";
import { keepNewPicture } from "./media";
import { pictureLimitWords } from "./mediaRules";
import { PictureDrop } from "./FileDrop";
import { ProductPhoto } from "./storefront/NoPhoto";
import { dropUndos, offerUndo } from "./undo";
import { MAX_MONEY, PRODUCT_MAX, typedMoney } from "./records";
import { kindWords, productsCopy } from "./productsContent";
import { KIND_ICONS } from "./kindIcons";
import { SizesEditor, sortSizes, type SizeRow } from "./SizesEditor";
import { PRODUCT_KINDS, kindHasSizes, kindShips, renamedSizes, sizeName, sizeTwice, type ProductKind } from "./safeOrder";
import { RudeNote } from "./RudeNote";
import { amountTooBig, currencyWord } from "./moneyText";
import { Jod } from "./Jod";
import { bad, card3d, FieldError, focusFirst, icon, inputClass, Label, RequiredNote, SaveButton, type StepProps, StepSave, TwoTone } from "./OnboardingParts";

/* The setup's fourth step (Onboarding.tsx): the first product */

/** The tick on a chosen card, an empty ring on the others. */
function ChoiceMark({ on }: { on: boolean }) {
  return (
    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full border-2 transition ${on ? "border-ink bg-ink text-onink" : "border-control text-transparent"}`} aria-hidden>
      <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="m5 12 5 5 9-10" />
      </svg>
    </span>
  );
}

/* ====================================================================
   Step 4: First product
   ==================================================================== */

/* the product made here before is one of his list: the step waits for it */
export function ProductStep(props: StepProps) {
  const { lang } = usePrefs();
  const { state } = useKind("products");
  if (props.store.product?.id && state === "failed") return <KindFailed lang={lang} kinds={["products"]} className="mt-6" />;
  if (props.store.product?.id && state === "loading") return <Skeleton className="mt-6 h-64 w-full" />;
  return <ProductForm {...props} />;
}

function ProductForm({ store, onSave }: StepProps) {
  const { lang } = usePrefs();
  const c = content[lang].onboarding;
  const p = c.product;

  /* The step opens with the product as it is now in the product list (it may have sold some, or been changed on the
     Products page), not the setup's older copy of it; saving writes back only what he changed here (setupProductSaver).
     The product was deleted since: the step makes a new one, starting from the setup's copy. */
  const [saved] = useState(() => {
    const copy = store.product;
    if (!copy?.id) return copy;
    const now = setupProductNow(copy.id);
    if (now) return now;
    const rest = { ...copy };
    delete rest.id;
    return rest;
  });
  const [keepProduct] = useState(() => setupProductSaver(saved));
  /* the same kinds, words and rules as the product form (Products.tsx): one list in productsContent.ts */
  const kw = kindWords[lang];
  const [kind, setKind] = useState<ProductKind>(saved?.kind ?? "standard");
  /* clothing and shoes: each size and how many of it (typed, so a string), in the product form's own editor */
  const [sizes, setSizes] = useState<SizeRow[]>(() => sortSizes((saved?.sizes ?? []).map((z): SizeRow => ({ name: z.name, quantity: String(z.quantity), from: z.name, ...(z.was ? { was: z.was } : {}) }))));
  const [name, setName] = useState(saved?.name ?? "");
  const [price, setPrice] = useState(saved?.price ?? "");
  /* optional, with the same limit and cleaning as the product editor's description */
  const [description, setDescription] = useState(saved?.description ?? "");
  const [image, setImage] = useState<string | null>(saved?.image ?? null);
  /* a chosen picture waiting to be cropped */
  const [imagePending, setImagePending] = useState("");
  /* the picture as it is being cropped, shown in the product preview right away */
  const [imageLive, setImageLive] = useState<string | null>(null);
  const [imageError, setImageError] = useState("");
  /* a photo still being read: Save waits for it (it would go without it) */
  const [imageReading, setImageReading] = useState(false);
  const [needsShipping, setNeedsShipping] = useState(saved?.shipping !== false);
  const [unlimited, setUnlimited] = useState(saved?.quantity === undefined);
  const [quantity, setQuantity] = useState(saved?.quantity !== undefined ? String(saved.quantity) : "");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [errors, setErrors] = useState<{ name?: string; price?: string; quantity?: string; sizes?: string }>({});
  const saving = useContext(StepSave);
  useLeaveGuard(useChanged([kind, sizes, name, price, description, image, needsShipping, unlimited, quantity]) && saving?.state !== "success");
  const created = useRef<string[]>([]);
  const savedUrl = useRef<string | null>(saved?.image ?? null);
  /* the picture as it is now, for the Undo after "Remove image" (it is put back only while no other one was picked) */
  const imageNow = useRef(image);
  useEffect(() => {
    imageNow.current = image;
  }, [image]);
  const removeImage = () => {
    const was = imageNow.current;
    if (!was) return;
    imageNow.current = null;
    setImage(null);
    setImageError("");
    offerUndo({
      scope: "setup-product",
      label: (l) => (l === "ar" ? "أُزيلت صورة المنتج" : "Product picture removed"),
      undo: () => {
        if (imageNow.current) return false;
        imageNow.current = was;
        setImage(was);
      },
    });
  };

  useEffect(() => {
    const urls = created.current;
    return () => {
      /* its undo needs the step and its pictures: it goes first */
      dropUndos("setup-product");
      urls.forEach((u) => u !== savedUrl.current && URL.revokeObjectURL(u));
    };
  }, []);

  /* As in the product form: a digital product or a service is never shipped, the others are unless he says no;
     clothing and shoes are sold in sizes, each with its own stock */
  const physical = kindShips(kind);
  const sized = kindHasSizes(kind);
  /* the product has colours (added on the Products page): its stock is kept colour by colour, so its kind, sizes and stock
     are shown and not changed here (setupProductOver never changes them either); the same notes as Products.tsx's */
  const held = !!saved && "colours" in saved && saved.colours === true;
  const toProducts = <a href="/products" className="font-semibold text-primary hover:underline">{lang === "ar" ? "صفحة المنتجات" : "the Products page"}</a>;
  const heldKindNote = lang === "ar" ? "لهذا المنتج ألوان، لذلك لا يتغير نوعه من هنا. يمكنك تغييره من " : "This product has colours, so its kind can't be changed here. You can change it on ";
  const heldSizesNote = lang === "ar" ? "مقاسات هذا المنتج وكمياتها محفوظة لكل لون، لذلك لا تتغير المقاسات ولا الكمية من هنا." : "This product's sizes and their stock are kept colour by colour, so its sizes and stock can't be changed here.";
  const heldNote = lang === "ar" ? "كمية هذا المنتج محفوظة لكل لون، لذلك لا تتغير الكمية من هنا. يمكنك تغييرها من " : "This product's stock is kept colour by colour, so its stock can't be changed here. You can change it on ";
  const chooseKind = (k: ProductKind) => {
    if (held) return;
    setNeedsShipping((v) => (!kindShips(k) ? false : !kindShips(kind) ? true : v));
    /* clothing sizes are not shoe sizes: switching between the two starts the sizes again (as in the product form) */
    if (sized && kindHasSizes(k) && k !== kind) setSizes([]);
    setKind(k);
    if (errors.sizes || errors.quantity) setErrors((x) => ({ ...x, sizes: undefined, quantity: undefined }));
  };

  /* the cut photo is sent at once; with no room for pictures (or none today) the one before stays, and he is told */
  const useCutPhoto = async (url: string) => {
    const was = imageNow.current;
    setImageError("");
    setImage(url);
    setImagePending("");
    setImageLive(null);
    const r = await keepNewPicture(url, "product");
    if ("problem" in r) setImageError(pictureLimitWords[lang][r.problem]);
    const kept = "problem" in r ? was : r.url;
    if (kept !== url) setImage((cur) => (cur === url ? kept : cur));
  };

  /* reads the chosen photo; what it gives back opens the cropper */
  const takePhoto = async (file: File) => {
    /* the same limit as the product editor (one rule, components/safe.ts) */
    if (file.size > mostBytes(imageRules.productPhoto)) {
      setImageError(p.imageTooBig);
      return;
    }
    const picked = await pickPicture(file, imageRules.productPhoto, 1600, "image/jpeg", 0.85);
    setImageError("problem" in picked ? uploadProblemFor(picked.problem, imageRules.productPhoto, lang) : "");
    if (!("url" in picked)) return;
    return () => setImagePending(picked.url);
  };

  /* "1.2.3", more than 3 decimals or an amount over a million is not a price */
  const priceNumber = Number(cleanMoney(price) || NaN);
  const shownName = name.trim() || p.productDefault;
  const hasData = name.trim() !== "" || price !== "" || image !== null || description.trim() !== "";

  /* The name and the price must be filled */
  const save = async () => {
    if (saving?.state === "loading") return;
    if (imageReading) return setImageError(pictureWaitWords[lang]);
    const next: typeof errors = {};
    if (visibleLength(name) < 2) next.name = p.errName;
    if (!(priceNumber > 0)) next.price = Number(price) > MAX_MONEY ? amountTooBig[lang] : p.errPrice;
    /* clothing and shoes: at least one size with a name (their stock is the sizes'), the product form's rule */
    const savedSizes = sortSizes(renamedSizes(sizes.map((z) => ({ ...z, name: sizeName(z.name), quantity: Math.max(0, Math.floor(Number(z.quantity) || 0)) })).filter((z) => z.name)));
    if (sized) {
      if (!savedSizes.length) next.sizes = kw.errSizes;
      /* two sizes with the same name would leave one of them without its stock */
      else if (sizeTwice(savedSizes)) next.sizes = kw.errSizesTwice(sizeTwice(savedSizes));
    } else if (!unlimited && quantity === "") next.quantity = p.errQuantity;
    /* a photo still in the cropper counts as it looks there now: no need to press Done first */
    const photo = imagePending ? imageLive ?? imagePending : image;
    if (imagePending) { setImage(photo); setImagePending(""); setImageLive(null); }
    /* every product needs a photo (as on the Products page, see productProblems) */
    const noPhoto = !photo;
    if (noPhoto) setImageError(p.errImage);
    setErrors(next);
    const wrong = (["name", "price", "sizes", "quantity"] as const).filter((k) => next[k]);
    if (wrong.length || noPhoto) {
      focusFirst([...(noPhoto ? ["ob-product-photo"] : []), ...wrong.map((k) => `ob-product-${k}`)]);
      return;
    }
    /* a photo not on the server yet goes first; no room for it: the one saved before is back, and he is told */
    let sentPhoto = photo;
    if (photo.startsWith("data:") && photo !== savedUrl.current) {
      saving?.start();
      const r = await keepNewPicture(photo, "product");
      if ("problem" in r) {
        saving?.finish(false);
        setImage(savedUrl.current);
        setImageError(pictureLimitWords[lang][r.problem]);
        focusFirst(["ob-product-photo"]);
        return;
      }
      sentPhoto = r.url;
      setImage(r.url);
    }
    savedUrl.current = sentPhoto;
    const product = {
      kind,
      name: cleanLine(name, ACCOUNT_LIMITS.productName),
      price: cleanMoney(price),
      /* clothing and shoes: their sizes are the stock (never unlimited); the others: the quantity, or none for unlimited */
      ...(sized ? { sizes: savedSizes } : unlimited ? {} : { quantity: Number(quantity) }),
      ...(physical && !needsShipping ? { shipping: false } : {}),
      image: sentPhoto,
      description: cleanLines(description, PRODUCT_MAX.description),
    };
    /* it becomes a real product, with its cropped picture, so the store shows it: both in one request, and the server gives
       a new one's id to the setup's copy */
    const from = sizes.flatMap((z) => (z.from ? [[sizeName(z.name), z.from] as const] : []));
    const withFrom = { ...product, ...(sized ? { sizes: savedSizes.map((z) => ({ ...z, from: new Map(from).get(z.name) })) } : {}) };
    const id = saved?.id !== undefined && setupProductNow(saved.id) ? saved.id : undefined;
    void onSave({ product: { ...product, ...(id !== undefined ? { id } : {}) } }, undefined, (setup) => keepProduct(withFrom, setup));
  };

  return (
    <div className="mt-6">
      <p className="font-bold">{p.typeQuestion}</p>
      <p className="mt-1 text-sm text-muted">{kw.kindHint}</p>
      {/* the product form's kinds, names and descriptions (productsContent.ts kindWords) */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {PRODUCT_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => chooseKind(k)}
            aria-pressed={kind === k}
            /* a product in colours: its kind stays as it is (heldKindNote) */
            disabled={held && kind !== k}
            className={`flex items-center gap-4 rounded-2xl border-2 bg-card p-4 text-start transition ${kind === k ? "border-primary shadow-md" : held ? "cursor-not-allowed border-fg/10 opacity-50" : "border-fg/10 hover:-translate-y-0.5 hover:border-primary/50"}`}
          >
            {/* The chosen kind: thick border and a tick; its icon is two-tone with nothing behind it (the icon rule), its
                pale shape turning Lavender */}
            <span className={`grid shrink-0 place-items-center transition ${kind === k ? "[--icon-tint:rgb(var(--lavender))]" : ""}`}><TwoTone icon={KIND_ICONS[k]} /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-bold">{kw.names[k]}</span>
              <span className="mt-0.5 block text-sm text-muted">{kw.about[k]}</span>
            </span>
            <ChoiceMark on={kind === k} />
          </button>
        ))}
      </div>
      {held && <p className="mt-3 text-sm text-muted">{heldKindNote}{toProducts}.</p>}

      <h3 className="mb-1 mt-10 font-bold">{p.dataTitle}</h3>
      {Object.values(errors).some(Boolean) && <div className="mb-4"><RequiredNote text={c.requiredNote} show /></div>}
      <div className="grid grid-cols-1 gap-8 rounded-2xl border border-fg/10 p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="space-y-6 lg:order-2">
          <div>
            {imagePending ? (
              <ImageCropper lang={lang} src={imagePending} shapes={["square", "tall", "wide"]} out={1200} type="image/jpeg" onLive={setImageLive} onCancel={() => { setImagePending(""); setImageLive(null); }} onDone={(url) => void useCutPhoto(url)} />
            ) : (
              <PictureDrop
                lang={lang}
                accept="image/png,image/jpeg,image/webp,image/gif"
                value={image ?? undefined}
                label={<>{p.imageAdd}<span className="ms-1 text-rose-600" aria-hidden>*</span></>}
                hint={p.imageHint}
                buttonId="ob-product-photo"
                describedBy={imageError ? "ob-product-photo-err" : undefined}
                onFile={takePhoto}
                onRemove={removeImage}
                onBusy={setImageReading}
              />
            )}
            {imageError && <p id="ob-product-photo-err" role="alert" className="mt-2 text-xs text-rose-600">{imageError}</p>}
          </div>

          <div>
            <Label title={p.nameLabel} required htmlFor="ob-product-name" />
            <input
              id="ob-product-name"
              required
              aria-invalid={!!errors.name}
              aria-describedby={errors.name ? "ob-product-name-err" : undefined}
              value={name}
              onChange={(e) => { setName(e.target.value); if (errors.name) setErrors((x) => ({ ...x, name: undefined })); }}
              placeholder={p.namePh}
              maxLength={ACCOUNT_LIMITS.productName}
              className={`${inputClass} h-12 ${errors.name ? bad : ""}`}
            />
            {errors.name && <FieldError id="ob-product-name-err">{errors.name}</FieldError>}
          </div>

          <div>
            <Label title={p.priceLabel} required htmlFor="ob-product-price" />
            <div className="relative">
              <span className="pointer-events-none absolute end-4 top-1/2 -translate-y-1/2 text-xs font-bold text-muted">{currencyWord(lang)}</span>
              <input
                id="ob-product-price"
                required
                aria-invalid={!!errors.price}
                aria-describedby={errors.price ? "ob-product-price-err" : undefined}
                value={price}
                onChange={(e) => { setPrice(typedMoney(e.target.value)); if (errors.price) setErrors((x) => ({ ...x, price: undefined })); }}
                inputMode="decimal"
                placeholder={p.pricePh}
                className={`${inputClass} h-12 pe-14 ${errors.price ? bad : ""}`}
              />
            </div>
            {errors.price && <FieldError id="ob-product-price-err">{errors.price}</FieldError>}
          </div>

          <div>
            <Label title={lang === "ar" ? "وصف المنتج" : "Product description"} optional={c.optional} htmlFor="ob-product-desc" />
            <textarea
              id="ob-product-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={lang === "ar" ? "اكتب التفاصيل التي يحتاجها عملاؤك" : "Write the details your customers need"}
              rows={3}
              maxLength={PRODUCT_MAX.description}
              className={`${inputClass} resize-y py-3`}
            />
            <RudeNote lang={lang} text={description} />
          </div>

          <div>
            <Label title={p.shippingLabel} />
            {physical ? (
              <div className="flex flex-wrap gap-5 text-sm">
                {[true, false].map((v) => (
                  <label key={String(v)} className="flex cursor-pointer items-center gap-2.5">
                    <input type="radio" name="shipping" checked={needsShipping === v} onChange={() => setNeedsShipping(v)} className="h-5 w-5 accent-[rgb(var(--primary))]" />
                    {v ? p.needsShipping : p.noShipping}
                  </label>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">{p.noShipping}</p>
            )}
          </div>

          {sized ? (
          /* clothing and shoes: the product form's size editor, a stock for each size (the size chart waits for the Products page) */
          <div>
            <SizesEditor
              id="ob-product-sizes"
              lang={lang}
              kind={kind}
              sizes={sizes}
              error={errors.sizes}
              inputClass={inputClass}
              /* a product in colours: each size's stock is its colours' together, shown and not typed here */
              lockedQty={held ? sizes.map((z) => Math.max(0, Math.floor(Number(z.quantity) || 0))) : undefined}
              lockedNote={held ? heldSizesNote : undefined}
              lockedSizes={held}
              onChange={(v) => { if (held) return; setSizes(v); if (errors.sizes) setErrors((x) => ({ ...x, sizes: undefined })); }}
            />
            <p className="mt-3 text-xs text-muted">
              {held && (lang === "ar" ? "يمكنك تغيير المقاسات والكميات من صفحة المنتجات. " : "You can change the sizes and stock on the Products page. ")}
              {lang === "ar" ? "يمكنك إضافة جدول المقاسات بعد الإعداد من " : "You can add a size chart after setup in "}
              <a href="/products" className="font-semibold text-primary hover:underline">{lang === "ar" ? "صفحة المنتجات" : "Products"}</a>.
            </p>
          </div>
          ) : (
          <div>
            <Label title={p.quantityLabel} />
            {held ? (
              /* a product in colours: the stock its colours hold (or no limit), shown and not changed here */
              <div className="rounded-xl border border-fg/10 bg-soft px-4 py-3 text-sm">
                <b className="block font-semibold">{unlimited ? productsCopy[lang].unlimitedShort : <>{kw.stockTotal} {productsCopy[lang].pieces(Number(quantity) || 0)}</>}</b>
                <span className="mt-0.5 block text-muted">{heldNote}{toProducts}.</span>
              </div>
            ) : (
            <StockChoice
              lang={lang}
              unlimited={unlimited}
              quantity={quantity}
              onUnlimited={(v) => { setUnlimited(v); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); }}
              onQuantity={(v) => { setQuantity(latin(v).replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, QTY_DIGITS)); if (errors.quantity) setErrors((x) => ({ ...x, quantity: undefined })); }}
              inputId="ob-product-quantity"
              inputClass={`${inputClass} ${errors.quantity ? bad : ""}`}
              error={errors.quantity}
              required
              neutral={!physical}
            />
            )}
          </div>
          )}

          <SaveButton onClick={save}>{p.add}</SaveButton>
        </div>

        {/* Live product preview */}
        <div className="lg:order-1">
          <div className="rounded-3xl bg-soft p-4 pb-6">
            <div className="flex justify-center gap-2" role="group">
              {(["mobile", "desktop"] as const).map((d) => (
                <button key={d} type="button" onClick={() => setDevice(d)} aria-pressed={device === d} title={d === "mobile" ? p.previewMobile : p.previewDesktop} className={`grid h-9 w-9 place-items-center rounded-lg transition ${device === d ? "bg-ink text-onink" : "text-muted hover:text-fg"}`}>
                  {d === "mobile" ? (
                    <svg {...icon} className="h-4 w-4"><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></svg>
                  ) : (
                    <svg {...icon} className="h-4 w-4"><rect x="3" y="4" width="18" height="12" rx="2" /><path d="M8 20h8M12 16v4" /></svg>
                  )}
                </button>
              ))}
            </div>

            <div className="mt-4">
              <Tilt max={20} className="store-preview">
                <div style={{ transformStyle: "preserve-3d" }}>
                  <div className={`mx-auto p-4 transition-all duration-500 ${card3d} ${device === "mobile" ? "max-w-[15rem]" : ""}`} style={{ transform: "translateZ(15px)", transformStyle: "preserve-3d" }}>
                    <div className={`flex gap-4 ${device === "mobile" ? "flex-col-reverse" : "items-center"}`}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-lg font-bold">{shownName}</p>
                        <p className="mt-2 text-sm font-semibold">
                          {priceNumber > 0 ? <Jod n={priceNumber} lang={lang} fixed curAs="span" /> : <span className="text-muted">-</span>}
                        </p>
                        {/* what he wrote about it, under "About this product" as the product page shows it (storefront/sections.tsx) */}
                        {description.trim() && (
                          <div className="mt-3">
                            <p className="text-[11px] font-bold">{lang === "ar" ? "عن المنتج" : "About this product"}</p>
                            <p dir="auto" className="mt-0.5 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-muted [overflow-wrap:anywhere]">{description.trim()}</p>
                          </div>
                        )}
                        <div className="mt-4 flex gap-2">
                          <span className="flex-1 rounded-md border border-fg/30 px-2 py-2 text-center text-[11px] font-semibold">{p.addToCart}</span>
                          <span className="flex-1 rounded-md bg-ink px-2 py-2 text-center text-[11px] font-semibold text-onink">{p.buyNow}</span>
                        </div>
                      </div>
                      {/* no photo yet: the store's own placeholder, as his store will show it */}
                      <div className={`shrink-0 overflow-hidden rounded-xl ${device === "mobile" ? "aspect-square w-full" : "h-32 w-32"}`} style={{ transform: "translateZ(40px)" }}>
                        <ProductPhoto src={imageLive ?? image} className="h-full w-full" />
                      </div>
                    </div>
                  </div>
                </div>
              </Tilt>
            </div>
            {!hasData && <p className="mt-6 text-center text-sm font-semibold text-primary">{p.previewEmpty}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
