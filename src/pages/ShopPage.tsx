import React, { useState, useEffect } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { doc, getDoc, collection, query, where, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, PackingList } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { useLandingFonts } from '../components/landing/useLandingFonts';
import '../marketplace/brand.css';
import { 
  Globe, 
  Mail, 
  Phone, 
  Twitter, 
  Instagram, 
  Linkedin, 
  Facebook, 
  MapPin, 
  Package, 
  Calendar, 
  ExternalLink, 
  ArrowLeft, 
  Share2,
  Lock,
  Compass,
  MessageCircle,
  X,
  Copy
} from 'lucide-react';
import { toast } from 'sonner';

export default function ShopPage() {
  useLandingFonts();
  const { uid } = useParams<{ uid: string }>();
  const navigate = useNavigate();
  const [shopOwner, setShopOwner] = useState<UserProfile | null>(null);
  const [listings, setListings] = useState<PackingList[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isContactModalOpen, setIsContactModalOpen] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'rent' | 'sale'>('all');
  const [globalCurrency, setGlobalCurrency] = useState('USD');

  const getCurrencySymbol = (code: string | undefined): string => {
    if (!code) return '$';
    switch (code.toUpperCase()) {
      case 'FJD': return 'FJ$';
      case 'AUD': return 'A$';
      case 'NZD': return 'NZ$';
      case 'GBP': return '£';
      case 'CAD': return 'C$';
      case 'EUR': return '€';
      case 'USD': return '$';
      default: return code.length <= 3 ? `$ (${code})` : code;
    }
  };

  useEffect(() => {
    const fetchShopData = async () => {
      if (!uid) {
        setError("Invalid Shop URL");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        
        // 1. Fetch global currency from admin settings
        try {
          const settingsDocSnap = await getDoc(doc(db, 'adminSettings', 'global'));
          if (settingsDocSnap.exists()) {
            const data = settingsDocSnap.data();
            if (data?.marketplaceRegionConfig?.defaultCurrency) {
              setGlobalCurrency(data.marketplaceRegionConfig.defaultCurrency);
            }
          }
        } catch (settingsError) {
          console.error("ShopPage: Error loading global settings currency:", settingsError);
        }

        // 2. Fetch the seller's public storefront profile. users/{uid} holds the full
        // account (email, plan, API keys) and is owner/admin-only, so a shopfront reads
        // the public copy the owner has published instead.
        const userDocSnap = await getDoc(doc(db, 'publicProfiles', uid));
        if (!userDocSnap.exists()) {
          setError("This shopfront does not exist or has been disabled.");
          setLoading(false);
          return;
        }

        const userData = { uid: userDocSnap.id, ...userDocSnap.data() } as UserProfile;
        setShopOwner(userData);

        // 3. Fetch all marketplace listings of this user
        const listingsQuery = query(
          collection(db, 'packingLists'),
          where('ownerId', '==', uid),
          where('marketplaceEnabled', '==', true)
        );
        const listingsSnap = await getDocs(listingsQuery);
        const listingsData = listingsSnap.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        })) as PackingList[];

        setListings(listingsData);
        setLoading(false);
      } catch (err) {
        console.error("Error loading shop data:", err);
        setError("Failed to initialize this shopfront.");
        setLoading(false);
      }
    };

    fetchShopData();
  }, [uid]);

  const handleShareShop = () => {
    navigator.clipboard.writeText(window.location.href);
    toast.success("Shop link copied.");
  };

  if (loading) {
    return (
      <div className="mk-browse" style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ width: '3rem', height: '3rem', border: '4px solid var(--hazard)', borderTopColor: 'transparent', borderRadius: '50%' }} className="animate-spin" />
      </div>
    );
  }

  if (error || !shopOwner) {
    return (
      <div className="mk mk__gate">
        <div className="mk__card mk__gate-card">
          <div className="mk__badge mk__badge--bad"><Lock size={24} /></div>
          <div>
            <h1 className="mk__h1" style={{ fontSize: '1.25rem' }}>Shopfront unavailable</h1>
            <p className="mk__lede">{error || 'This shopfront could not be loaded.'}</p>
          </div>
          <button type="button" onClick={() => navigate('/marketplace')} className="mk__btn mk__btn--primary">
            Back to marketplace
          </button>
        </div>
      </div>
    );
  }

  // Default images if not populated
  const defaultLogo = `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent(shopOwner.storeName || shopOwner.displayName)}`;
  const shopName = shopOwner.storeName || shopOwner.displayName || 'Shop';
  const activeCover = shopOwner.storeCoverImage || '';
  const activeLogo = shopOwner.storeLogo || shopOwner.photoURL || defaultLogo;

  const isRent = (t?: string) => t?.toLowerCase() === 'rental' || t?.toLowerCase() === 'rent';
  const isSale = (t?: string) => t?.toLowerCase() === 'sale';
  const filteredListings = listings.filter(item => {
    if (filterType === 'rent') return isRent(item.transactionType) || !item.transactionType;
    if (filterType === 'sale') return isSale(item.transactionType);
    return true;
  });
  const rentCount = listings.filter(i => isRent(i.transactionType) || !i.transactionType).length;
  const saleCount = listings.filter(i => isSale(i.transactionType)).length;

  const socials = [
    shopOwner.storeTwitter && { href: `https://twitter.com/${shopOwner.storeTwitter.replace('@', '')}`, label: 'Twitter / X', Icon: Twitter },
    shopOwner.storeInstagram && { href: `https://instagram.com/${shopOwner.storeInstagram.replace('@', '')}`, label: 'Instagram', Icon: Instagram },
    shopOwner.storeLinkedin && { href: shopOwner.storeLinkedin.startsWith('http') ? shopOwner.storeLinkedin : `https://linkedin.com/in/${shopOwner.storeLinkedin}`, label: 'LinkedIn', Icon: Linkedin },
    shopOwner.storeFacebook && { href: shopOwner.storeFacebook.startsWith('http') ? shopOwner.storeFacebook : `https://facebook.com/${shopOwner.storeFacebook}`, label: 'Facebook', Icon: Facebook },
  ].filter(Boolean) as { href: string; label: string; Icon: React.ComponentType<{ size?: number }> }[];

  const memberSince = shopOwner.createdAt ? new Date(shopOwner.createdAt).getFullYear() : null;
  const linkStyle: React.CSSProperties = { color: 'var(--ink)', fontWeight: 600, textDecoration: 'underline', wordBreak: 'break-all' };

  return (
    <div className="mk-browse" style={{ minHeight: '100vh', paddingBottom: '5rem' }}>
      <div className="mk-browse__inner" style={{ display: 'grid', gap: '1.5rem' }}>
        <div className="mk-browse__header" style={{ paddingBottom: '1rem' }}>
          <Link to="/marketplace" className="mk__btn" style={{ minHeight: '2.25rem', padding: '.375rem .875rem', fontSize: '.75rem' }}>
            <ArrowLeft size={14} />
            <span>Marketplace</span>
          </Link>
          <button type="button" onClick={handleShareShop} className="mk__btn" style={{ minHeight: '2.25rem', padding: '.375rem .875rem', fontSize: '.75rem' }}>
            <Share2 size={14} />
            <span>Copy shop link</span>
          </button>
        </div>

        {activeCover && (
          <div className="mk-gallery" style={{ aspectRatio: '21/6' }}>
            <img src={activeCover} alt="" referrerPolicy="no-referrer" />
          </div>
        )}

        <div className="mk__card mk__panel" style={{ display: 'grid', gap: '1.5rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1.25rem' }}>
            <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'center', minWidth: 0 }}>
              <div className="mk__photo" style={{ width: '6rem', flex: 'none' }}>
                <img src={activeLogo} alt={shopName} referrerPolicy="no-referrer" />
              </div>
              <div style={{ minWidth: 0 }}>
                <h1 className="mk__h1">{shopName}</h1>
                {shopOwner.storeBio && <p className="mk__lede">{shopOwner.storeBio}</p>}
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.375rem 1rem', marginTop: '.625rem' }} className="mk__label">
                  {shopOwner.location && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}><MapPin size={12} />{shopOwner.location}</span>}
                  {memberSince && <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}><Calendar size={12} />Member since {memberSince}</span>}
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.25rem' }}><Package size={12} />{listings.length} {listings.length === 1 ? 'listing' : 'listings'}</span>
                </div>
              </div>
            </div>
            <button type="button" onClick={() => setIsContactModalOpen(true)} className="mk__btn mk__btn--primary">
              Contact seller
            </button>
          </div>

          <div className="mk__spec-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))' }}>
            <div>
              <div className="mk__label"><Globe size={12} style={{ display: 'inline', marginRight: '.25rem' }} />Website</div>
              <div className="mk__value">
                {shopOwner.storeWebsite
                  ? <a href={shopOwner.storeWebsite} target="_blank" rel="noopener noreferrer" style={linkStyle}>{shopOwner.storeWebsite.replace(/^https?:\/\/(www\.)?/, '')} <ExternalLink size={11} style={{ display: 'inline' }} /></a>
                  : <span style={{ color: 'var(--ink-soft)' }}>Not provided</span>}
              </div>
            </div>
            <div>
              <div className="mk__label"><Mail size={12} style={{ display: 'inline', marginRight: '.25rem' }} />Email</div>
              <div className="mk__value">
                {shopOwner.storeEmail
                  ? <a href={`mailto:${shopOwner.storeEmail}`} style={linkStyle}>{shopOwner.storeEmail}</a>
                  : <span style={{ color: 'var(--ink-soft)' }}>Not provided</span>}
              </div>
            </div>
            <div>
              <div className="mk__label"><Phone size={12} style={{ display: 'inline', marginRight: '.25rem' }} />Phone</div>
              <div className="mk__value">
                {shopOwner.storePhone
                  ? <a href={`tel:${shopOwner.storePhone}`} style={linkStyle}>{shopOwner.storePhone}</a>
                  : <span style={{ color: 'var(--ink-soft)' }}>Not provided</span>}
              </div>
            </div>
            <div>
              <div className="mk__label"><Compass size={12} style={{ display: 'inline', marginRight: '.25rem' }} />Social</div>
              <div className="mk__value" style={{ display: 'flex', gap: '.625rem', flexWrap: 'wrap' }}>
                {socials.length > 0
                  ? socials.map(({ href, label, Icon }) => (
                      <a key={label} href={href} target="_blank" rel="noopener noreferrer" title={label} aria-label={label} style={{ color: 'var(--ink)' }}><Icon size={18} /></a>
                    ))
                  : <span style={{ color: 'var(--ink-soft)' }}>None linked</span>}
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="mk-rail__head">
            <div>
              <h2 className="mk-rail__title">Listings</h2>
              <p className="mk-browse__eyebrow" style={{ marginTop: '.25rem' }}>Published by {shopName}</p>
            </div>
            <div className="mk-browse__switch">
              {([['all', `All (${listings.length})`], ['rent', `Rent (${rentCount})`], ['sale', `Buy (${saleCount})`]] as const).map(([key, label]) => (
                <button key={key} type="button" aria-pressed={filterType === key} onClick={() => setFilterType(key)}>{label}</button>
              ))}
            </div>
          </div>

          {filteredListings.length > 0 ? (
            <div className="mk-grid">
              {filteredListings.map((item) => {
                const sale = isSale(item.transactionType);
                return (
                  <div
                    key={item.id}
                    className="mk-item"
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/marketplace/${item.id}`)}
                    onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/marketplace/${item.id}`); }}
                  >
                    <div className="mk-item__photo" style={{ aspectRatio: '4/3' }}>
                      {item.image && <img src={item.image} alt={item.name} referrerPolicy="no-referrer" />}
                      <span className="mk-item__flag">{sale ? 'For sale' : 'For rent'}</span>
                    </div>
                    <div className="mk-item__body">
                      <div>
                        <p className="mk-item__brand">{item.category?.replace(/-/g, ' ') || 'Production'}</p>
                        <h3 className="mk-item__name">{item.name}</h3>
                        {item.description && <p className="mk-item__brand" style={{ textTransform: 'none', fontWeight: 500, marginTop: '.25rem' }}>{item.description}</p>}
                      </div>
                      <div className="mk-item__foot">
                        <span className="mk-item__price">
                          {item.marketplacePrice ? `${getCurrencySymbol(item.marketplaceCurrency || globalCurrency)}${item.marketplacePrice}` : 'Ask for rate'}
                          {item.marketplacePrice && !sale ? <span> /day</span> : null}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="mk-grid">
              <div className="mk-empty">{listings.length === 0 ? 'This seller has no listings yet.' : 'No listings match this filter.'}</div>
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {isContactModalOpen && (
          <div>
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsContactModalOpen(false)} className="mk-modal__backdrop" />
            <div className="mk-modal__wrap">
              <motion.div
                initial={{ scale: 0.97, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.97, opacity: 0 }}
                className="mk-modal__panel mk"
                style={{ maxWidth: '26rem' }}
              >
                <div className="mk-modal__head">
                  <div>
                    <span className="mk__label">Contact</span>
                    <h3 className="mk-modal__title">{shopName}</h3>
                  </div>
                  <button type="button" className="mk-modal__close" onClick={() => setIsContactModalOpen(false)} aria-label="Close"><X size={14} /></button>
                </div>
                <div className="mk-modal__body">
                  {!shopOwner.storePhone && !shopOwner.storeEmail && (
                    <div className="mk-empty">This seller has not added contact details.</div>
                  )}

                  {shopOwner.storePhone && (
                    <a
                      href={`https://wa.me/${shopOwner.storePhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent('Hi, I saw your gear listings on Packer Tools and wanted to ask about them.')}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mk__btn"
                      style={{ justifyContent: 'flex-start' }}
                    >
                      <MessageCircle size={16} />
                      <span>Message on WhatsApp</span>
                    </a>
                  )}

                  {shopOwner.storeEmail && (
                    <div style={{ display: 'flex', gap: '.5rem' }}>
                      <a href={`mailto:${shopOwner.storeEmail}`} className="mk__btn" style={{ flex: 1, justifyContent: 'flex-start', minWidth: 0 }}>
                        <Mail size={16} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{shopOwner.storeEmail}</span>
                      </a>
                      <button
                        type="button"
                        className="mk__btn"
                        aria-label="Copy email address"
                        onClick={() => { navigator.clipboard.writeText(shopOwner.storeEmail || ''); toast.success('Email copied.'); }}
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  )}

                  {shopOwner.storePhone && (
                    <div style={{ display: 'flex', gap: '.5rem' }}>
                      <a href={`tel:${shopOwner.storePhone}`} className="mk__btn" style={{ flex: 1, justifyContent: 'flex-start' }}>
                        <Phone size={16} />
                        <span>{shopOwner.storePhone}</span>
                      </a>
                      <button
                        type="button"
                        className="mk__btn"
                        aria-label="Copy phone number"
                        onClick={() => { navigator.clipboard.writeText(shopOwner.storePhone || ''); toast.success('Phone number copied.'); }}
                      >
                        <Copy size={16} />
                      </button>
                    </div>
                  )}

                  <p className="mk__footer-note">Say you found them on Packer Tools. Agree on rate, dates and payment directly with the seller.</p>
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
