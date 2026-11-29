import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  HelpCircle,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Star,
} from 'lucide-react';
import { BoutiqueConfig, CartItem, PageBlock, Product, ProductReview } from '../types';
import { formatCurrency } from '../data/seedData';
import { ProductImage } from './ProductImage';

interface PageRendererProps {
  blocks: PageBlock[];
  boutique: BoutiqueConfig;
  products: Product[];
  reviews: ProductReview[];
  onAddToCart?: (product: Product) => void;
  onSelectProduct?: (product: Product) => void;
  onSubmitReview?: (payload: {
    productId: string;
    authorName: string;
    rating: number;
    comment: string;
  }) => Promise<void>;
}

export function PageRenderer({
  blocks,
  boutique,
  products,
  reviews,
  onAddToCart,
  onSelectProduct,
}: PageRendererProps) {
  const [contactSent, setContactSent] = useState(false);
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactEmail.trim()) return;
    setContactSent(true);
    setContactName('');
    setContactEmail('');
    setContactMessage('');
  };

  return (
    <div className="space-y-16 pb-16">
      {blocks.map((block) => {
        switch (block.type) {
          case 'hero':
            return (
              <section key={block.id} className="max-w-[1280px] mx-auto px-6 py-8">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
                  <div className="lg:col-span-6 flex flex-col justify-between bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-12">
                    <div className="space-y-5">
                      {block.subtitle && (
                        <p className="text-xs font-medium text-[#71717A] tracking-wider uppercase">
                          {block.subtitle}
                        </p>
                      )}
                      <h1 className="font-serif text-4xl sm:text-5xl lg:text-6xl font-semibold tracking-tight leading-[1.08] text-[#18181B] text-balance">
                        {block.title || boutique.name}
                      </h1>
                      <p className="text-base leading-relaxed text-[#52525B]">
                        {block.content || boutique.tagline}
                      </p>
                    </div>

                    {block.buttonText && (
                      <div className="pt-8 mt-8 border-t border-[#E6E4DE]">
                        <a
                          href={block.buttonUrl || '#collection'}
                          className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors whitespace-nowrap"
                        >
                          {block.buttonText}
                          <ArrowRight className="w-4 h-4" />
                        </a>
                      </div>
                    )}
                  </div>

                  <div className="lg:col-span-6 min-h-[360px] lg:min-h-[460px] rounded-xl overflow-hidden border border-[#E6E4DE] bg-[#F1F0EC]">
                    {block.imageUrl ? (
                      <ProductImage
                        src={block.imageUrl}
                        alt={block.title || boutique.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center p-8 text-center text-[#71717A]">
                        [Visuel Hero]
                      </div>
                    )}
                  </div>
                </div>
              </section>
            );

          case 'richtext':
            return (
              <section key={block.id} className="max-w-[900px] mx-auto px-6 py-6">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 space-y-4">
                  {block.title && (
                    <h2 className="font-serif text-2xl lg:text-3xl font-semibold text-[#18181B]">
                      {block.title}
                    </h2>
                  )}
                  {block.subtitle && (
                    <p className="text-sm font-medium text-[#71717A]">{block.subtitle}</p>
                  )}
                  <div className="text-sm sm:text-base text-[#52525B] leading-relaxed whitespace-pre-line">
                    {block.content}
                  </div>
                </div>
              </section>
            );

          case 'image':
            return (
              <section key={block.id} className="max-w-[1280px] mx-auto px-6 py-6">
                <div className="space-y-3">
                  {block.title && (
                    <h2 className="font-serif text-2xl font-semibold text-[#18181B] text-center">
                      {block.title}
                    </h2>
                  )}
                  <div className="aspect-[16/9] w-full max-h-[500px] rounded-xl overflow-hidden border border-[#E6E4DE] bg-[#F1F0EC]">
                    {block.imageUrl && (
                      <ProductImage
                        src={block.imageUrl}
                        alt={block.title || 'Image'}
                        className="w-full h-full object-cover"
                      />
                    )}
                  </div>
                </div>
              </section>
            );

          case 'productgrid':
          case 'featuredproducts': {
            const displayProducts =
              block.type === 'featuredproducts'
                ? products.filter((p) => p.featured || p.active).slice(0, 4)
                : products.filter((p) => p.active);

            return (
              <section
                key={block.id}
                id="collection"
                className="max-w-[1280px] mx-auto px-6 py-8"
              >
                <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E6E4DE]">
                  <div>
                    {block.subtitle && (
                      <p className="text-xs text-[#71717A] mb-1">{block.subtitle}</p>
                    )}
                    <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                      {block.title || 'Catalogue de la Boutique'}
                    </h2>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 mt-8">
                  {displayProducts.map((product) => (
                    <article
                      key={product.id}
                      className="group bg-white border border-[#E6E4DE] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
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
                          <div className="flex items-center justify-between gap-2 text-xs text-[#71717A]">
                            <span>
                              {product.category} ·{' '}
                              <span className="font-mono">{product.sku}</span>
                            </span>
                            {product.featured && (
                              <span className="text-[#9A6B2F] font-medium">Signature</span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onSelectProduct?.(product)}
                            className="mt-2 text-left block w-full cursor-pointer"
                          >
                            <h3 className="text-base font-semibold text-[#18181B] group-hover:text-[#1B4332] transition-colors">
                              {product.name}
                            </h3>
                          </button>

                          <p className="mt-1.5 text-sm text-[#52525B] line-clamp-2 leading-relaxed">
                            {product.description}
                          </p>
                        </div>

                        <div className="pt-4 border-t border-[#E6E4DE] flex items-center justify-between gap-2">
                          <span className="font-mono text-[15px] font-semibold text-[#18181B] tabular-nums">
                            {formatCurrency(product.price)}
                          </span>
                          <button
                            type="button"
                            disabled={product.stock <= 0}
                            onClick={() => onAddToCart?.(product)}
                            className="px-4 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:bg-[#E4E4E7] disabled:text-[#71717A] disabled:cursor-not-allowed transition-colors cursor-pointer"
                          >
                            {product.stock > 0 ? 'Ajouter' : 'Rupture'}
                          </button>
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          }

          case 'testimonials':
            return (
              <section key={block.id} className="max-w-[1280px] mx-auto px-6 py-8">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 space-y-8">
                  <div className="text-center max-w-xl mx-auto space-y-2">
                    <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                      {block.title || 'Avis & Retours clients'}
                    </h2>
                    {block.subtitle && (
                      <p className="text-sm text-[#52525B]">{block.subtitle}</p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {(block.items || []).map((item) => (
                      <div
                        key={item.id}
                        className="bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl p-6 space-y-4 flex flex-col justify-between"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center gap-1 text-[#9A6B2F]">
                            {Array.from({ length: item.rating || 5 }).map((_, i) => (
                              <Star key={i} className="w-4 h-4 fill-[#9A6B2F]" />
                            ))}
                          </div>
                          <p className="text-sm text-[#52525B] leading-relaxed italic">
                            « {item.description} »
                          </p>
                        </div>
                        <p className="text-xs font-semibold text-[#18181B] pt-3 border-t border-[#E6E4DE]">
                          {item.author || item.title || 'Client vérifié'}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );

          case 'faq':
            return (
              <section key={block.id} className="max-w-[900px] mx-auto px-6 py-8">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 space-y-6">
                  <h2 className="font-serif text-3xl font-semibold text-[#18181B] text-center">
                    {block.title || 'Questions fréquentes'}
                  </h2>
                  <div className="space-y-4">
                    {(block.items || []).map((faq) => (
                      <div
                        key={faq.id}
                        className="p-5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-xl space-y-2"
                      >
                        <h3 className="text-sm font-semibold text-[#18181B] flex items-center gap-2">
                          <HelpCircle className="w-4 h-4 text-[#1B4332] shrink-0" />
                          {faq.question || faq.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-[#52525B] leading-relaxed pl-6">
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
              <section key={block.id} className="max-w-[900px] mx-auto px-6 py-8">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 space-y-6">
                  <h2 className="font-serif text-2xl font-semibold text-[#18181B] text-center">
                    {block.title || 'Horaires d’ouverture'}
                  </h2>
                  <div className="max-w-md mx-auto divide-y divide-[#E6E4DE]">
                    {(block.items || []).map((hr) => (
                      <div
                        key={hr.id}
                        className="py-3 flex items-center justify-between text-sm"
                      >
                        <span className="font-medium text-[#18181B] flex items-center gap-2">
                          <Clock className="w-4 h-4 text-[#71717A]" />
                          {hr.title}
                        </span>
                        <span className="font-mono tabular-nums text-[#52525B]">
                          {hr.description}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </section>
            );

          case 'contactform':
            return (
              <section key={block.id} className="max-w-[800px] mx-auto px-6 py-8">
                <div className="bg-white border border-[#E6E4DE] rounded-xl p-8 lg:p-10 space-y-6">
                  <div className="text-center space-y-2">
                    <h2 className="font-serif text-3xl font-semibold text-[#18181B]">
                      {block.title || 'Contactez-nous'}
                    </h2>
                    <p className="text-sm text-[#52525B]">{boutique.city}</p>
                  </div>

                  {contactSent ? (
                    <div className="p-6 bg-[#1B4332]/5 border border-[#1B4332]/20 rounded-xl text-center space-y-3">
                      <CheckCircle2 className="w-8 h-8 text-[#1B4332] mx-auto" />
                      <p className="text-sm font-semibold text-[#18181B]">
                        Message bien envoyé !
                      </p>
                      <p className="text-xs text-[#52525B]">
                        Nous vous répondrons dans les plus brefs délais.
                      </p>
                    </div>
                  ) : (
                    <form onSubmit={handleContactSubmit} className="space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-[#52525B]">
                            Votre nom
                          </label>
                          <input
                            type="text"
                            required
                            value={contactName}
                            onChange={(e) => setContactName(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                        <div className="space-y-1">
                          <label className="text-xs font-medium text-[#52525B]">
                            Votre e-mail
                          </label>
                          <input
                            type="email"
                            required
                            value={contactEmail}
                            onChange={(e) => setContactEmail(e.target.value)}
                            className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                          />
                        </div>
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-medium text-[#52525B]">
                          Message
                        </label>
                        <textarea
                          rows={4}
                          required
                          value={contactMessage}
                          onChange={(e) => setContactMessage(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg resize-none"
                        />
                      </div>
                      <button
                        type="submit"
                        className="w-full py-3 text-sm font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] transition-colors cursor-pointer"
                      >
                        {block.buttonText || 'Envoyer le message'}
                      </button>
                    </form>
                  )}
                </div>
              </section>
            );

          case 'cta':
            return (
              <section key={block.id} className="max-w-[1280px] mx-auto px-6 py-8">
                <div className="bg-[#1B4332] text-white rounded-2xl p-8 lg:p-12 text-center space-y-6">
                  <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight">
                    {block.title || 'Prêt à commander vos articles favoris ?'}
                  </h2>
                  <p className="text-sm sm:text-base text-white/80 max-w-xl mx-auto leading-relaxed">
                    {block.content || boutique.tagline}
                  </p>
                  <a
                    href={block.buttonUrl || '#collection'}
                    className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold bg-white text-[#1B4332] rounded-lg hover:bg-[#FAF9F6] transition-colors"
                  >
                    {block.buttonText || 'Voir le catalogue'}
                    <ArrowRight className="w-4 h-4" />
                  </a>
                </div>
              </section>
            );

          default:
            return (
              <div key={block.id} className="max-w-[1280px] mx-auto px-6 py-4">
                <div className="p-4 bg-white border border-[#E6E4DE] rounded-xl text-xs text-[#71717A]">
                  Bloc personnalisé [{block.type}] : {block.title || 'Sans titre'}
                </div>
              </div>
            );
        }
      })}
    </div>
  );
}
