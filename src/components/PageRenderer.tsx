import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  MapPin,
  Star,
} from 'lucide-react';
import {
  BlockLayout,
  BoutiqueConfig,
  ContactSubmissionResponse,
  PageBlock,
  ProductReview,
  StorefrontProduct,
} from '../types';
import { formatCurrency } from '../data/seedData';
import {
  filterStorefrontProducts,
  getProductAvailability,
  getPublicProductStock,
  isProductOrderable,
  isSafeUrl,
  sanitizeSafeUrl,
} from '../utils/cms';
import { ProductImage } from './ProductImage';

interface PageRendererProps {
  blocks: PageBlock[];
  boutique: BoutiqueConfig;
  products: StorefrontProduct[];
  reviews: ProductReview[];
  pageSlug?: string;
  onlineOrderingEnabled?: boolean;
  stockBadgesEnabled?: boolean;
  onNavigatePath?: (path: string) => void;
  onAddToCart?: (product: StorefrontProduct) => void;
  onSelectProduct?: (product: StorefrontProduct) => void;
  onSubmitReview?: (payload: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
}

function getLayoutSectionClass(layout?: BlockLayout): string {
  const paddingClass =
    layout?.padding === 'compact'
      ? 'py-3'
      : layout?.padding === 'spacious'
        ? 'py-12'
        : 'py-7';
  const alignClass = layout?.align === 'center' ? 'text-center' : '';
  return `${paddingClass} ${alignClass}`.trim();
}

function getGridColsClass(columns?: 1 | 2 | 3): string {
  if (columns === 1) return 'grid-cols-1';
  if (columns === 2) return 'grid-cols-1 md:grid-cols-2';
  return 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3';
}

function getSurfaceToneStyle(layout?: BlockLayout): React.CSSProperties {
  if (layout?.tone === 'accent') {
    return {
      backgroundColor: 'var(--cms-accent, #1B4332)',
      color: 'var(--cms-accent-fg, #FFFFFF)',
      borderColor: 'var(--cms-accent, #1B4332)',
      borderRadius: 'var(--cms-radius, 0.75rem)',
    };
  }
  if (layout?.tone === 'surface') {
    return {
      backgroundColor: 'var(--cms-bg, #FAF9F6)',
      color: 'var(--cms-text, #18181B)',
      borderColor: 'var(--cms-border, #E6E4DE)',
      borderRadius: 'var(--cms-radius, 0.75rem)',
    };
  }
  return {
    backgroundColor: 'var(--cms-surface, #FFFFFF)',
    color: 'var(--cms-text, #18181B)',
    borderColor: 'var(--cms-border, #E6E4DE)',
    borderRadius: 'var(--cms-radius, 0.75rem)',
  };
}

export function PageRenderer({
  blocks,
  boutique,
  products,
  pageSlug,
  onlineOrderingEnabled = true,
  stockBadgesEnabled = true,
  onNavigatePath,
  onAddToCart,
  onSelectProduct,
}: PageRendererProps) {
  const [contactSent, setContactSent] = useState(false);
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactHoneypot, setContactHoneypot] = useState('');
  const formStartedAtRef = useRef<number>(Date.now());

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);

    const trimmedName = contactName.trim();
    const trimmedEmail = contactEmail.trim();
    const trimmedMessage = contactMessage.trim();

    if (trimmedName.length < 2) {
      setContactError('Veuillez saisir votre nom (2 caractères minimum).');
      return;
    }
    if (trimmedEmail.length < 5 || !trimmedEmail.includes('@')) {
      setContactError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (trimmedMessage.length < 10) {
      setContactError('Votre message doit contenir au moins 10 caractères.');
      return;
    }

    setContactSubmitting(true);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          message: trimmedMessage,
          siteId: boutique.id || 'main',
          boutiqueName: boutique.name,
          pageSlug: pageSlug || 'contact',
          website: contactHoneypot,
          formStartedAt: formStartedAtRef.current,
        }),
      });

      let data: ContactSubmissionResponse | null = null;
      try {
        data = (await response.json()) as ContactSubmissionResponse;
      } catch {
        data = null;
      }

      if (!response.ok || !data?.ok) {
        setContactError(
          data?.error ||
            'Impossible de transmettre votre message pour le moment. Réessayez dans un instant.',
        );
        return;
      }

      setContactSent(true);
      setContactName('');
      setContactEmail('');
      setContactMessage('');
      setContactHoneypot('');
    } catch {
      setContactError('Erreur réseau lors de l’envoi du message.');
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleLinkClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    safeHref: string,
  ) => {
    if (
      onNavigatePath &&
      safeHref.startsWith('/') &&
      !safeHref.startsWith('//')
    ) {
      e.preventDefault();
      onNavigatePath(safeHref);
    }
  };

  const renderStockStatus = (product: StorefrontProduct) => {
    if (!stockBadgesEnabled) return null;
    const availability = getProductAvailability(product);
    const exactStock = getPublicProductStock(product);
    if (availability === 'out_of_stock') {
      return <span className="text-xs font-medium text-[#DC2626]">Rupture</span>;
    }
    if (availability === 'low_stock') {
      return (
        <span className="text-xs font-medium text-[#D97706] tabular-nums">
          {typeof exactStock === 'number'
            ? `Dernières pièces (${exactStock})`
            : 'Stock limité'}
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-[#16A34A] tabular-nums">
        {typeof exactStock === 'number' ? `${exactStock} en stock` : 'Disponible'}
      </span>
    );
  };

  const containerStyle: React.CSSProperties = {
    maxWidth: 'var(--cms-container, 1280px)',
  };

  return (
    <div className="space-y-12 pb-16">
      {blocks.map((block) => {
        const safeBtnUrl = sanitizeSafeUrl(block.buttonUrl, '#collection');
        const safeImgUrl = isSafeUrl(block.imageUrl) ? block.imageUrl : '';
        const layout = block.settings?.layout;
        const sectionPadClass = getLayoutSectionClass(layout);
        const gridColsClass = getGridColsClass(layout?.columns);
        const toneStyle = getSurfaceToneStyle(layout);
        const isAccentTone = layout?.tone === 'accent';

        switch (block.type) {
          case 'hero':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass}`}
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div
                    style={toneStyle}
                    className="lg:col-span-6 flex flex-col justify-between border p-8 lg:p-12"
                  >
                    <div className="space-y-5">
                      {block.subtitle && (
                        <p
                          className="text-xs font-medium tracking-wider uppercase"
                          style={{
                            color: isAccentTone
                              ? 'var(--cms-accent-fg, #FFFFFF)'
                              : 'var(--cms-muted, #71717A)',
                            opacity: isAccentTone ? 0.85 : 1,
                          }}
                        >
                          {block.subtitle}
                        </p>
                      )}
                      <h1
                        className="text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08] text-balance"
                        style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                      >
                        {block.title || boutique.name}
                      </h1>
                      <p
                        className="text-base leading-relaxed"
                        style={{
                          color: isAccentTone
                            ? 'var(--cms-accent-fg, #FFFFFF)'
                            : 'var(--cms-muted, #52525B)',
                          opacity: isAccentTone ? 0.9 : 1,
                        }}
                      >
                        {block.content || boutique.tagline}
                      </p>
                    </div>

                    {block.buttonText && (
                      <div
                        className="pt-8 mt-8 border-t"
                        style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                      >
                        <a
                          href={safeBtnUrl}
                          onClick={(e) => handleLinkClick(e, safeBtnUrl)}
                          style={
                            isAccentTone
                              ? {
                                  backgroundColor: 'var(--cms-surface, #FFFFFF)',
                                  color: 'var(--cms-accent, #1B4332)',
                                }
                              : {
                                  backgroundColor: 'var(--cms-accent, #1B4332)',
                                  color: 'var(--cms-accent-fg, #FFFFFF)',
                                }
                          }
                          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg hover:opacity-90 transition-opacity whitespace-nowrap"
                        >
                          {block.buttonText}
                          <ArrowRight className="w-4 h-4" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div
                    className="lg:col-span-6 min-h-[340px] lg:min-h-[440px] overflow-hidden border bg-[#F1F0EC]"
                    style={{
                      borderColor: 'var(--cms-border, #E6E4DE)',
                      borderRadius: 'var(--cms-radius, 0.75rem)',
                    }}
                  >
                    {safeImgUrl ? (
                      <ProductImage
                        src={safeImgUrl}
                        alt={block.title || boutique.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-8 text-center text-[#71717A]">
                        Visuel d’illustration
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );

          case 'richtext':
            return (
              <section
                key={block.id}
                className={`max-w-[900px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div
                  style={toneStyle}
                  className="border p-8 lg:p-10 space-y-4"
                >
                  {block.title && (
                    <h2
                      className="text-2xl lg:text-3xl font-semibold"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title}
                    </h2>
                  )}
                  {block.subtitle && (
                    <p
                      className="text-sm font-medium"
                      style={{
                        color: isAccentTone
                          ? 'var(--cms-accent-fg, #FFFFFF)'
                          : 'var(--cms-muted, #71717A)',
                      }}
                    >
                      {block.subtitle}
                    </p>
                  )}
                  <div
                    className="text-sm sm:text-base leading-relaxed whitespace-pre-line"
                    style={{
                      color: isAccentTone
                        ? 'var(--cms-accent-fg, #FFFFFF)'
                        : 'var(--cms-muted, #52525B)',
                    }}
                  >
                    {block.content}
                  </div>
                </div>
              </section>
            );

          case 'image':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass}`}
              >
                <div className="space-y-3">
                  {block.title && (
                    <h2
                      className="text-2xl font-semibold text-center"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title}
                    </h2>
                  )}
                  <div
                    className="aspect-[16/9] w-full max-h-[500px] overflow-hidden border bg-[#F1F0EC]"
                    style={{
                      borderColor: 'var(--cms-border, #E6E4DE)',
                      borderRadius: 'var(--cms-radius, 0.75rem)',
                    }}
                  >
                    {safeImgUrl && (
                      <ProductImage
                        src={safeImgUrl}
                        alt={block.title || 'Image'}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>
              </section>
            );

          case 'video': {
            const safeVideoUrl = isSafeUrl(block.imageUrl) ? block.imageUrl : '';
            return (
              <section
                key={block.id}
                className={`max-w-[960px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-6 lg:p-8 space-y-4">
                  {block.title && (
                    <h2
                      className="text-2xl font-semibold"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title}
                    </h2>
                  )}
                  {safeVideoUrl ? (
                    <video
                      src={safeVideoUrl}
                      controls
                      className="w-full rounded-lg bg-black max-h-[460px]"
                    />
                  ) : (
                    <div className="p-8 text-center text-xs text-[#71717A] border border-dashed rounded-lg">
                      Ajoutez une URL vidéo (MP4/WebM) depuis la médiathèque.
                    </div>
                  )}
                </div>
              </section>
            );
          }

          case 'imagegallery':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass} space-y-6`}
              >
                {(block.title || block.subtitle) && (
                  <div className="text-center space-y-1">
                    {block.title && (
                      <h2
                        className="text-3xl font-semibold"
                        style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                      >
                        {block.title}
                      </h2>
                    )}
                    {block.subtitle && (
                      <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                        {block.subtitle}
                      </p>
                    )}
                  </div>
                )}
                <div className={`grid ${gridColsClass} gap-6`}>
                  {(block.items || []).map((item) => {
                    const itemImg = isSafeUrl(item.imageUrl) ? item.imageUrl : '';
                    return (
                      <figure
                        key={item.id}
                        style={toneStyle}
                        className="border overflow-hidden"
                      >
                        <div className="aspect-[4/3] bg-[#F1F0EC]">
                          {itemImg && (
                            <ProductImage
                              src={itemImg}
                              alt={item.title || 'Galerie'}
                              className="w-full h-full object-cover"
                            />
                          )}
                        </div>
                        {(item.title || item.description) && (
                          <figcaption className="p-4 space-y-1 text-left">
                            {item.title && (
                              <p className="text-sm font-semibold">{item.title}</p>
                            )}
                            {item.description && (
                              <p
                                className="text-xs"
                                style={{ color: 'var(--cms-muted, #52525B)' }}
                              >
                                {item.description}
                              </p>
                            )}
                          </figcaption>
                        )}
                      </figure>
                    );
                  })}
                </div>
              </section>
            );

          case 'productgrid':
          case 'featuredproducts': {
            const displayProducts = filterStorefrontProducts(
              products,
              block.type,
              block.settings,
            );

            return (
              <section
                key={block.id}
                id="collection"
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass}`}
              >
                <div
                  className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b"
                  style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                >
                  <div>
                    {block.subtitle && (
                      <p
                        className="text-xs mb-1"
                        style={{ color: 'var(--cms-muted, #71717A)' }}
                      >
                        {block.subtitle}
                      </p>
                    )}
                    <h2
                      className="text-3xl font-semibold"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title ||
                        (block.type === 'featuredproducts'
                          ? 'Sélection Signature'
                          : 'Catalogue de la Boutique')}
                    </h2>
                  </div>
                </div>

                {displayProducts.length === 0 ? (
                  <div
                    style={toneStyle}
                    className="mt-8 border p-8 text-center text-sm"
                  >
                    Aucun article disponible pour cette sélection.
                  </div>
                ) : (
                  <div className={`grid ${gridColsClass} gap-8 mt-8`}>
                    {displayProducts.map((product) => {
                      const orderable = isProductOrderable(product);
                      const hasVariants = Boolean(product.variants && product.variants.length > 0);
                      return (
                        <article
                          key={product.id}
                          style={toneStyle}
                          className="group border overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5 text-left"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectProduct?.(product)}
                            className="aspect-[4/3] w-full bg-[#F1F0EC] overflow-hidden text-left cursor-pointer"
                          >
                            <ProductImage
                              src={product.imageUrl}
                              alt={product.name}
                              category={product.category}
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                            />
                          </button>

                          <div className="p-6 flex-1 flex flex-col justify-between gap-4">
                            <div>
                              <div
                                className="flex items-center justify-between gap-2 text-xs"
                                style={{ color: 'var(--cms-muted, #71717A)' }}
                              >
                                <span>
                                  {product.category} ·{' '}
                                  <span className="font-mono">{product.sku}</span>
                                </span>
                                {product.featured && (
                                  <span className="text-[#9A6B2F] font-medium">
                                    Signature
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                onClick={() => onSelectProduct?.(product)}
                                className="mt-2 text-left block w-full cursor-pointer"
                              >
                                <h3 className="text-base font-semibold transition-colors">
                                  {product.name}
                                </h3>
                              </button>

                              <p
                                className="mt-1.5 text-sm line-clamp-2 leading-relaxed"
                                style={{ color: 'var(--cms-muted, #52525B)' }}
                              >
                                {product.description}
                              </p>
                              {hasVariants && (
                                <p className="mt-1.5 text-[11px] font-mono text-[#71717A]">
                                  {product.variants?.length} options disponibles
                                </p>
                              )}
                            </div>

                            <div
                              className="pt-4 border-t space-y-2.5"
                              style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[15px] font-semibold tabular-nums">
                                  {hasVariants ? 'À partir de ' : ''}
                                  {formatCurrency(product.price)}
                                </span>
                                {renderStockStatus(product)}
                              </div>

                              {onlineOrderingEnabled ? (
                                <button
                                  type="button"
                                  disabled={!orderable}
                                  onClick={() =>
                                    hasVariants && onSelectProduct
                                      ? onSelectProduct(product)
                                      : onAddToCart?.(product)
                                  }
                                  style={
                                    orderable
                                      ? {
                                          backgroundColor: 'var(--cms-accent, #1B4332)',
                                          color: 'var(--cms-accent-fg, #FFFFFF)',
                                        }
                                      : undefined
                                  }
                                  className="w-full px-4 py-2 text-xs font-semibold rounded-lg hover:opacity-90 disabled:bg-[#E4E4E7] disabled:text-[#71717A] disabled:cursor-not-allowed transition-opacity cursor-pointer"
                                >
                                  {!orderable
                                    ? 'Rupture'
                                    : hasVariants
                                      ? 'Choisir une option'
                                      : 'Ajouter au panier'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectProduct?.(product)}
                                  className="w-full px-4 py-2 text-xs font-medium border rounded-lg hover:opacity-80 transition-opacity cursor-pointer"
                                  style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                                >
                                  Consulter la fiche
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          }

          case 'categorygrid':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass} space-y-6`}
              >
                <div className="text-center space-y-1">
                  <h2
                    className="text-3xl font-semibold"
                    style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                  >
                    {block.title || 'Nos rayons & savoir-faire'}
                  </h2>
                  {block.subtitle && (
                    <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                      {block.subtitle}
                    </p>
                  )}
                </div>
                <div className={`grid ${gridColsClass} gap-6`}>
                  {(block.items || []).map((cat) => (
                    <div
                      key={cat.id}
                      style={toneStyle}
                      className="border p-6 space-y-2 text-left"
                    >
                      <h3 className="text-base font-semibold">{cat.title}</h3>
                      {cat.description && (
                        <p
                          className="text-sm leading-relaxed"
                          style={{ color: 'var(--cms-muted, #52525B)' }}
                        >
                          {cat.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );

          case 'testimonials':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-8 lg:p-10 space-y-8">
                  <div className="text-center max-w-xl mx-auto space-y-2">
                    <h2
                      className="text-3xl font-semibold"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title || 'Témoignages'}
                    </h2>
                    {block.subtitle && (
                      <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                        {block.subtitle}
                      </p>
                    )}
                  </div>

                  <div className={`grid ${gridColsClass} gap-6`}>
                    {(block.items || []).map((item) => (
                      <div
                        key={item.id}
                        style={{
                          backgroundColor: 'var(--cms-bg, #FAF9F6)',
                          borderColor: 'var(--cms-border, #E6E4DE)',
                          borderRadius: 'var(--cms-radius, 0.75rem)',
                        }}
                        className="border p-6 space-y-4 flex flex-col justify-between text-left"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center gap-1 text-[#9A6B2F]">
                            {Array.from({
                              length: Math.min(5, Math.max(1, item.rating || 5)),
                            }).map((_, i) => (
                              <Star key={i} className="w-4 h-4 fill-[#9A6B2F]" />
                            ))}
                          </div>
                          <p
                            className="text-sm leading-relaxed italic"
                            style={{ color: 'var(--cms-muted, #52525B)' }}
                          >
                            « {item.description} »
                          </p>
                        </div>
                        <p
                          className="text-xs font-semibold pt-3 border-t"
                          style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                        >
                          {item.author || item.title || 'Témoignage'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );

          case 'faq':
            return (
              <section
                key={block.id}
                className={`max-w-[900px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-8 lg:p-10 space-y-6">
                  <h2
                    className="text-3xl font-semibold text-center"
                    style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                  >
                    {block.title || 'Questions fréquentes'}
                  </h2>
                  <div className="space-y-4">
                    {(block.items || []).map((faq) => (
                      <div
                        key={faq.id}
                        style={{
                          backgroundColor: 'var(--cms-bg, #FAF9F6)',
                          borderColor: 'var(--cms-border, #E6E4DE)',
                          borderRadius: 'var(--cms-radius, 0.75rem)',
                        }}
                        className="p-5 border space-y-2 text-left"
                      >
                        <h3 className="text-sm font-semibold flex items-center gap-2">
                          <HelpCircle
                            className="w-4 h-4 shrink-0"
                            style={{ color: 'var(--cms-accent, #1B4332)' }}
                          />
                          {faq.question || faq.title}
                        </h3>
                        <p
                          className="text-xs sm:text-sm leading-relaxed pl-6"
                          style={{ color: 'var(--cms-muted, #52525B)' }}
                        >
                          {faq.answer || faq.description}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );

          case 'openinghours':
            return (
              <section
                key={block.id}
                className={`max-w-[900px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-8 lg:p-10 space-y-6">
                  <h2
                    className="text-2xl font-semibold text-center"
                    style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                  >
                    {block.title || 'Horaires d’ouverture'}
                  </h2>
                  {(block.items || []).length === 0 ? (
                    <p
                      className="text-xs text-center"
                      style={{ color: 'var(--cms-muted, #71717A)' }}
                    >
                      Aucun horaire renseigné pour le moment.
                    </p>
                  ) : (
                    <div
                      className="max-w-md mx-auto divide-y"
                      style={{ borderColor: 'var(--cms-border, #E6E4DE)' }}
                    >
                      {(block.items || []).map((hr) => (
                        <div
                          key={hr.id}
                          className="py-3 flex items-center justify-between text-sm"
                        >
                          <span className="font-medium flex items-center gap-2">
                            <Clock className="w-4 h-4 opacity-60" />
                            {hr.title}
                          </span>
                          <span
                            className="font-mono tabular-nums"
                            style={{ color: 'var(--cms-muted, #52525B)' }}
                          >
                            {hr.description}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>
            );

          case 'map':
            return (
              <section
                key={block.id}
                className={`max-w-[900px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-8 space-y-3">
                  <div
                    className="flex items-center gap-2"
                    style={{ color: 'var(--cms-accent, #1B4332)' }}
                  >
                    <MapPin className="w-5 h-5" />
                    <h2
                      className="text-2xl font-semibold"
                      style={{
                        fontFamily: 'var(--cms-font-display, Georgia, serif)',
                        color: 'var(--cms-text, #18181B)',
                      }}
                    >
                      {block.title || 'Nous situer'}
                    </h2>
                  </div>
                  <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                    {block.content || boutique.city}
                  </p>
                </div>
              </section>
            );

          case 'blogfeed':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass} space-y-6`}
              >
                <div className="space-y-1">
                  <h2
                    className="text-3xl font-semibold"
                    style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                  >
                    {block.title || 'Actualités & Savoir-faire'}
                  </h2>
                  {block.subtitle && (
                    <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                      {block.subtitle}
                    </p>
                  )}
                </div>
                <div className={`grid ${gridColsClass} gap-6`}>
                  {(block.items || []).map((post) => (
                    <article
                      key={post.id}
                      style={toneStyle}
                      className="border p-6 space-y-2 text-left"
                    >
                      {post.subtitle && (
                        <p
                          className="text-xs font-mono"
                          style={{ color: 'var(--cms-muted, #71717A)' }}
                        >
                          {post.subtitle}
                        </p>
                      )}
                      <h3 className="text-base font-semibold">{post.title}</h3>
                      {post.description && (
                        <p
                          className="text-sm leading-relaxed"
                          style={{ color: 'var(--cms-muted, #52525B)' }}
                        >
                          {post.description}
                        </p>
                      )}
                    </article>
                  ))}
                </div>
              </section>
            );

          case 'contactform':
            return (
              <section
                key={block.id}
                className={`max-w-[800px] mx-auto px-6 ${sectionPadClass}`}
              >
                <div style={toneStyle} className="border p-8 lg:p-10 space-y-6 text-left">
                  <div className="text-center space-y-2">
                    <h2
                      className="text-3xl font-semibold"
                      style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                    >
                      {block.title || 'Contactez-nous'}
                    </h2>
                    <p className="text-sm" style={{ color: 'var(--cms-muted, #52525B)' }}>
                      {boutique.city}
                    </p>
                  </div>

                  {contactSent ? (
                    <div className="p-6 bg-[#1B4332]/5 border border-[#1B4332]/20 rounded-xl text-center space-y-3">
                      <CheckCircle2 className="w-8 h-8 text-[#1B4332] mx-auto" />
                      <p className="text-sm font-semibold">Message bien transmis !</p>
                      <p className="text-xs" style={{ color: 'var(--cms-muted, #52525B)' }}>
                        Votre demande a été enregistrée. L’équipe vous répondra dans les plus brefs délais.
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setContactSent(false);
                          formStartedAtRef.current = Date.now();
                        }}
                        className="px-4 py-2 text-xs font-medium border border-[#E6E4DE] bg-white text-[#18181B] rounded-lg hover:bg-[#FAF9F6] cursor-pointer"
                      >
                        Envoyer un autre message
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={(e) => void handleContactSubmit(e)} className="space-y-4">
                      <div className="sr-only" aria-hidden="true">
                        <label htmlFor={`website-${block.id}`}>Site web</label>
                        <input
                          id={`website-${block.id}`}
                          type="text"
                          name="website"
                          tabIndex={-1}
                          autoComplete="off"
                          value={contactHoneypot}
                          onChange={(e) => setContactHoneypot(e.target.value)}
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Votre nom</label>
                          <input
                            type="text"
                            required
                            minLength={2}
                            maxLength={100}
                            value={contactName}
                            onChange={(e) => setContactName(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#FAF9F6] text-[#18181B] border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium">Votre e-mail</label>
                          <input
                            type="email"
                            required
                            maxLength={120}
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#FAF9F6] text-[#18181B] border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium">Message</label>
                        <textarea
                          rows={4}
                          required
                          minLength={10}
                          maxLength={2000}
                          value={contactMessage}
                          onChange={(e) => setContactMessage(e.target.value)}
                          placeholder="Précisez votre demande (10 caractères minimum)..."
                          className="w-full px-3 py-2 text-sm bg-[#FAF9F6] text-[#18181B] border border-[#E6E4DE] rounded-lg resize-none"
                        />
                      </div>
                      {contactError && (
                        <div className="flex items-center gap-2 p-3 text-xs text-[#DC2626] bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          <span>{contactError}</span>
                        </div>
                      )}
                      <button
                        type="submit"
                        disabled={contactSubmitting}
                        style={{
                          backgroundColor: 'var(--cms-accent, #1B4332)',
                          color: 'var(--cms-accent-fg, #FFFFFF)',
                        }}
                        className="w-full py-3 text-sm font-semibold rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
                      >
                        {contactSubmitting
                          ? 'Envoi en cours...'
                          : block.buttonText || 'Envoyer le message'}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            );

          case 'cta':
            return (
              <section
                key={block.id}
                style={containerStyle}
                className={`mx-auto px-6 ${sectionPadClass}`}
              >
                <div
                  style={{
                    backgroundColor: 'var(--cms-accent, #1B4332)',
                    color: 'var(--cms-accent-fg, #FFFFFF)',
                    borderRadius: 'var(--cms-radius, 1rem)',
                  }}
                  className="p-8 lg:p-12 text-center space-y-6"
                >
                  <h2
                    className="text-3xl sm:text-4xl font-semibold tracking-tight"
                    style={{ fontFamily: 'var(--cms-font-display, Georgia, serif)' }}
                  >
                    {block.title || 'Prêt à commander vos articles favoris ?'}
                  </h2>
                  <p className="text-sm sm:text-base opacity-85 max-w-xl mx-auto leading-relaxed">
                    {block.content || boutique.tagline}
                  </p>
                  <a
                    href={safeBtnUrl}
                    onClick={(e) => handleLinkClick(e, safeBtnUrl)}
                    style={{
                      backgroundColor: 'var(--cms-surface, #FFFFFF)',
                      color: 'var(--cms-accent, #1B4332)',
                    }}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg hover:opacity-95 transition-opacity"
                  >
                    {block.buttonText || 'Voir le catalogue'}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </section>
            );

          default:
            return (
              <div key={block.id} style={containerStyle} className="mx-auto px-6 py-4">
                <div style={toneStyle} className="p-4 border text-xs">
                  Section [{block.type}] : {block.title || 'Sans titre'}
                </div>
              </div>
            );
        }
      })}
    </div>
  );
}
