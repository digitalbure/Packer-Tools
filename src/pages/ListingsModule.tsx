import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { collection, query, where, onSnapshot, addDoc, updateDoc, doc, deleteDoc, getDocs } from 'firebase/firestore';
import { db } from '../firebase';
import { UserProfile, PackingList, AdminSettings } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Package, 
  Tag, 
  Plus, 
  DollarSign, 
  Calendar, 
  Check, 
  X, 
  ArrowRight, 
  CheckCircle2, 
  AlertCircle, 
  ShoppingBag, 
  Globe, 
  Info,
  Clock,
  Trash2,
  Sliders,
  TrendingUp,
  FileText,
  Bookmark,
  Copy,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import { toast } from 'sonner';
import { quoteInFrilensa, frilensaStageLabel } from '../lib/frilensa';
import ReservationCharges from '../components/ReservationCharges';
import { isFeatureEnabled } from '../lib/featureUtils';
import '../booking/booking.css';
import '../marketplace/brand.css';
import { useLandingFonts } from '../components/landing/useLandingFonts';
import { Lock, Shield, Crown } from 'lucide-react';
import OwnerPickupPoints from '../booking/OwnerPickupPoints';
import { usePickupPoints } from '../booking/usePickupPoints';
import PickupDropoffWidget, { PickupDropoffState } from '../components/PickupDropoffWidget';

interface ListingsModuleProps {
  user: UserProfile;
  adminSettings: AdminSettings | null;
}

const CATEGORY_OPTIONS: [string, string][] = [
  ['cinema-cameras', 'Cinema cameras'], ['cinema-lenses', 'Cinema lenses'], ['photography-lenses', 'Photography lenses'],
  ['still-hybrid', 'Still / hybrid cameras'], ['lighting-electric', 'Lighting / electric'], ['audio', 'Audio gear'],
  ['ge-packages', 'G&E packages'], ['heavy-machinery', 'Heavy machinery and cranes'], ['power-tools', 'Power tools'],
  ['site-scaffolding', 'Site scaffolding'], ['diagnostics', 'Diagnostics'], ['imaging', 'Imaging'],
  ['patient-monitors', 'Patient monitors'], ['clinical-pipettes', 'Clinical pipettes'], ['warehouse-logistics', 'Warehouse logistics'],
];

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="bk__field">
      <span className="bk__label">{label}</span>
      {children}
    </label>
  );
}

function ModalShell({ title, onClose, maxWidth = '34rem', children }: { title: string; onClose: () => void; maxWidth?: string; children: React.ReactNode }) {
  return (
    <div>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="mk-modal__backdrop" />
      <div className="mk-modal__wrap">
        <motion.div
          initial={{ scale: 0.97, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.97, opacity: 0 }}
          className="mk-modal__panel mk"
          style={{ maxWidth }}
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <div className="mk-modal__head">
            <h3 className="mk-modal__title" style={{ margin: 0 }}>{title}</h3>
            <button type="button" className="mk-modal__close" onClick={onClose} aria-label="Close"><X size={14} /></button>
          </div>
          <div className="mk-modal__body">{children}</div>
        </motion.div>
      </div>
    </div>
  );
}

type RouteMode = 'preset' | 'custom';
function RouteFields(props: {
  points: { id: string; name: string }[];
  pickup: { type: RouteMode; locationId: string; address: string; setType: (v: RouteMode) => void; setLocationId: (v: string) => void; setAddress: (v: string) => void };
  dropoff: { type: RouteMode; locationId: string; address: string; setType: (v: RouteMode) => void; setLocationId: (v: string) => void; setAddress: (v: string) => void };
}) {
  const side = (label: string, s: typeof props.pickup) => (
    <div className="mk__form-grid">
      <Field label={`${label} location`}>
        <select className="bk__input" value={s.type} onChange={(e) => s.setType(e.target.value as RouteMode)}>
          <option value="preset">Saved point</option>
          <option value="custom">Other address</option>
        </select>
      </Field>
      {s.type === 'preset' ? (
        <Field label={`${label} point`}>
          <select className="bk__input" value={s.locationId} onChange={(e) => s.setLocationId(e.target.value)}>
            {props.points.length === 0 && <option value="">No saved points</option>}
            {props.points.map((pt) => <option key={pt.id} value={pt.id}>{pt.name}</option>)}
          </select>
        </Field>
      ) : (
        <Field label={`${label} address`}>
          <input className="bk__input" type="text" required placeholder="e.g. 54 Beach Rd, Coral Coast" value={s.address} onChange={(e) => s.setAddress(e.target.value)} />
        </Field>
      )}
    </div>
  );
  return (
    <fieldset className="mk__note" style={{ display: 'grid', gap: '.75rem', margin: 0 }}>
      <legend className="mk__label" style={{ padding: '0 .375rem' }}>Pickup and drop-off</legend>
      {side('Pickup', props.pickup)}
      {side('Drop-off', props.dropoff)}
    </fieldset>
  );
}

export default function ListingsModule({ user, adminSettings }: ListingsModuleProps) {
  useLandingFonts();
  const pickupChoices = usePickupPoints(user.uid);
  const pointName = (id?: string) => pickupChoices.points.find((pt) => pt.id === id)?.name || 'Saved location';
  const [activeSubTab, setActiveSubTab] = useState<'console' | 'bookings' | 'gear-bookings' | 'settings'>('console');
  const [lists, setLists] = useState<PackingList[]>([]);
  const [pickupDropoffState, setPickupDropoffState] = useState<PickupDropoffState | null>(null);

  // Gear Bookings and Reservation State
  const [gearBookings, setGearBookings] = useState<any[]>([]);
  const [quotingBookingId, setQuotingBookingId] = useState<string | null>(null);
  // A draft quote in Frilensa (invoicing) for a booking; see Profile → Frilensa.
  const handleQuoteInFrilensa = async (bookingId: string) => {
    setQuotingBookingId(bookingId);
    try {
      const quote = await quoteInFrilensa(bookingId);
      toast.success(`Draft quote ${quote.number} created in Frilensa. Check it and send it from Frilensa.`, quote.appUrl ? { action: { label: 'Review and send', onClick: () => window.open(quote.appUrl, '_blank', 'noopener,noreferrer') } } : undefined);
    } catch (err: any) {
      const notConnected = /connect frilensa/i.test(err.message || '');
      toast.error(err.message, notConnected ? { action: { label: 'Connect', onClick: () => navigate('/profile?tab=frilensa') } } : undefined);
    } finally {
      setQuotingBookingId(null);
    }
  };
  const [userGear, setUserGear] = useState<any[]>([]);
  const [customConditions, setCustomConditions] = useState<string[]>([]);
  const [newCondition, setNewCondition] = useState("");
  const [isReserveModalOpen, setIsReserveModalOpen] = useState(false);

  // Manual booking sub-form states
  const [selectedGearId, setSelectedGearId] = useState("");
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [depositPaid, setDepositPaid] = useState(false);
  const [selectedBookingConditions, setSelectedBookingConditions] = useState<string[]>([]);
  const [reservationType, setReservationType] = useState<'free' | 'deposit' | 'custom'>('deposit');

  // Calendar State
  const [currentYear, setCurrentYear] = useState(2026);
  const [currentMonth, setCurrentMonth] = useState(5); // 0-indexed, 5 = June
  const [loading, setLoading] = useState(true);
  const [isCreatingListing, setIsCreatingListing] = useState(false);
  const [showEditPriceModal, setShowEditPriceModal] = useState<PackingList | null>(null);

  // New Listing Form Field States
  const [newListName, setNewListName] = useState('');
  const [newListPrice, setNewListPrice] = useState(0);
  const [newListCurrency, setNewListCurrency] = useState('USD');
  const [newListDetails, setNewListDetails] = useState('');
  const [newListDeposit, setNewListDeposit] = useState(0);
  const [newListCategory, setNewListCategory] = useState('cinema-cameras');
  const [newListTransactionType, setNewListTransactionType] = useState<'rent' | 'sale'>('rent');
  const [newListPickupType, setNewListPickupType] = useState<'preset' | 'custom'>('preset');
  const [newListPickupLocationId, setNewListPickupLocationId] = useState('');
  const [newListPickupCustomAddress, setNewListPickupCustomAddress] = useState('');
  const [newListDropoffType, setNewListDropoffType] = useState<'preset' | 'custom'>('preset');
  const [newListDropoffLocationId, setNewListDropoffLocationId] = useState('');
  const [newListDropoffCustomAddress, setNewListDropoffCustomAddress] = useState('');

  // Edit Price Form State
  const [editPrice, setEditPrice] = useState(0);
  const [editDeposit, setEditDeposit] = useState(0);
  const [editDetails, setEditDetails] = useState('');
  const [editCurrency, setEditCurrency] = useState('USD');
  const [editCategory, setEditCategory] = useState('cinema-cameras');
  const [editTransactionType, setEditTransactionType] = useState<'rent' | 'sale'>('rent');
  const [editPickupType, setEditPickupType] = useState<'preset' | 'custom'>('preset');
  const [editPickupLocationId, setEditPickupLocationId] = useState('');
  const [editPickupCustomAddress, setEditPickupCustomAddress] = useState('');
  const [editDropoffType, setEditDropoffType] = useState<'preset' | 'custom'>('preset');
  const [editDropoffLocationId, setEditDropoffLocationId] = useState('');
  const [editDropoffCustomAddress, setEditDropoffCustomAddress] = useState('');
  const [editImage, setEditImage] = useState('');
  const [editVideoUrl, setEditVideoUrl] = useState('');

  // Lens taxonomy edit states
  const [editBrand, setEditBrand] = useState('');
  const [editModel, setEditModel] = useState('');
  const [editLensType, setEditLensType] = useState('');
  const [editLensMount, setEditLensMount] = useState('');
  const [editFocalLength, setEditFocalLength] = useState('');
  const [editMaxAperture, setEditMaxAperture] = useState('');
  const [editFormatCoverage, setEditFormatCoverage] = useState('');
  const [editFocusType, setEditFocusType] = useState('');

  const navigate = useNavigate();
  const location = useLocation();

  const getCurrencySymbol = (code: string | undefined): string => {
    const targetCode = code || adminSettings?.marketplaceRegionConfig?.defaultCurrency || 'USD';
    switch (targetCode.toUpperCase()) {
      case 'FJD': return 'FJ$';
      case 'AUD': return 'A$';
      case 'NZD': return 'NZ$';
      case 'GBP': return '£';
      case 'CAD': return 'C$';
      case 'EUR': return '€';
      case 'USD': return '$';
      default: return '$';
    }
  };

  useEffect(() => {
    if (adminSettings?.marketplaceRegionConfig?.defaultCurrency) {
      setNewListCurrency(adminSettings.marketplaceRegionConfig.defaultCurrency);
      setEditCurrency(adminSettings.marketplaceRegionConfig.defaultCurrency);
    }
  }, [adminSettings]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('create') === 'true') {
      setIsCreatingListing(true);
      // Clean query parameter
      navigate('/listings', { replace: true });
    }
  }, [location.search, navigate]);

  useEffect(() => {
    if (!user?.uid) return;
    const qLists = query(collection(db, 'packingLists'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(qLists, (snapshot) => {
      const fetchedLists = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as PackingList[];
      setLists(fetchedLists.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()));
      setLoading(false);
    }, (error) => {
      console.error("Error listening to user packing lists:", error);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user.uid]);

  // Fetch user's own gear items
  useEffect(() => {
    if (!user?.uid) return;
    const qGear = query(collection(db, 'users', user.uid, 'gearLibrary'));
    const unsubscribe = onSnapshot(qGear, (snapshot) => {
      const fetchedGear = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      setUserGear(fetchedGear);
    }, (err) => {
      console.error("Error fetching gear library:", err);
    });
    return () => unsubscribe();
  }, [user.uid]);

  // Fetch reservations (bookings)
  useEffect(() => {
    if (!user?.uid) return;
    const qBookings = query(collection(db, 'gearBookings'), where('ownerId', '==', user.uid));
    const unsubscribe = onSnapshot(qBookings, (snapshot) => {
      const fetchedBookings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as any[];
      // Sort by startDate ascending
      fetchedBookings.sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());
      setGearBookings(fetchedBookings);
    }, (err) => {
      console.error("Error listening to gear bookings:", err);
    });
    return () => unsubscribe();
  }, [user.uid]);

  // Fetch custom conditions
  useEffect(() => {
    if (!user?.uid) return;
    const qConditions = query(collection(db, 'users', user.uid, 'bookingConditions'));
    getDocs(qConditions).then(snapshot => {
      if (!snapshot.empty) {
        const condList = snapshot.docs.map(doc => doc.data().name as string);
        setCustomConditions(condList);
      }
    }).catch(e => console.error("Error getting custom conditions:", e));
  }, [user.uid]);

  const handleSaveManualReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGearId || !clientName || !startDate || !endDate) {
      toast.error("Choose a gear item, enter a client name, and set the dates.");
      return;
    }

    const gearItem = userGear.find(g => g.id === selectedGearId);
    if (!gearItem) return;

    try {
      const bookingData = {
        gearId: selectedGearId,
        gearName: `${gearItem.brand || ''} ${gearItem.model || gearItem.name}`.trim(),
        brand: gearItem.brand || '',
        ownerId: user.uid,
        clientName,
        clientEmail,
        clientPhone,
        startDate,
        endDate,
        depositAmount: gearItem.rentalDeposit || 0,
        paymentStatus: reservationType === 'free' ? 'Free' : (depositPaid ? 'Deposit Paid' : 'Pending Deposit'),
        reservationType,
        customConditions: selectedBookingConditions,
        createdAt: new Date().toISOString(),
        pickupDropoff: pickupDropoffState ? {
          pickupType: pickupDropoffState.pickupType,
          pickupLocationId: pickupDropoffState.pickupLocationId,
          pickupCustomAddress: pickupDropoffState.pickupCustomAddress,
          pickupTimeSlot: pickupDropoffState.pickupTimeSlot,
          pickupNotes: pickupDropoffState.pickupNotes,
          dropoffType: pickupDropoffState.dropoffType,
          dropoffLocationId: pickupDropoffState.dropoffLocationId,
          dropoffCustomAddress: pickupDropoffState.dropoffCustomAddress,
          dropoffTimeSlot: pickupDropoffState.dropoffTimeSlot,
          dropoffNotes: pickupDropoffState.dropoffNotes,
          distanceKm: pickupDropoffState.distanceKm,
          transitCost: pickupDropoffState.transitCost,
        } : null
      };

      await addDoc(collection(db, 'gearBookings'), bookingData);

      // Reset form
      setSelectedGearId("");
      setClientName("");
      setClientEmail("");
      setClientPhone("");
      setStartDate("");
      setEndDate("");
      setDepositPaid(false);
      setSelectedBookingConditions([]);
      setPickupDropoffState(null);
      setIsReserveModalOpen(false);

      toast.success("Reservation created.");
    } catch (error) {
      console.error(error);
      toast.error("Could not create the reservation. Try again.");
    }
  };

  const handleAddCondition = async () => {
    if (!newCondition.trim()) return;
    const trimmed = newCondition.trim();
    if (customConditions.includes(trimmed)) {
      toast.error("That condition is already in the list.");
      return;
    }
    const updated = [...customConditions, trimmed];
    setCustomConditions(updated);
    setNewCondition("");
    toast.success("Condition saved.");
    
    try {
      await addDoc(collection(db, 'users', user.uid, 'bookingConditions'), { name: trimmed });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteCondition = async (index: number) => {
    const val = customConditions[index];
    const updated = customConditions.filter((_, idx) => idx !== index);
    setCustomConditions(updated);
    toast.info("Condition removed.");

    try {
      const q = query(collection(db, 'users', user.uid, 'bookingConditions'), where('name', '==', val));
      const snap = await getDocs(q);
      snap.forEach(async (d) => {
        await deleteDoc(doc(db, 'users', user.uid, 'bookingConditions', d.id));
      });
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeleteBooking = async (bookingId: string) => {
    if (!window.confirm("Are you sure you want to cancel this reservation? This cannot be undone.")) return;
    try {
      await deleteDoc(doc(db, 'gearBookings', bookingId));
      toast.success("Reservation cancelled. The dates are free again.");
    } catch (e) {
      console.error(e);
      toast.error("Could not cancel the reservation. Try again.");
    }
  };

  const handleToggleDepositPayment = async (booking: any) => {
    try {
      const nextPaid = booking.paymentStatus === 'Deposit Paid' ? 'Pending Deposit' : 'Deposit Paid';
      await updateDoc(doc(db, 'gearBookings', booking.id), {
        paymentStatus: nextPaid
      });
      toast.success(`Marked ${String(nextPaid).toLowerCase()}.`);
    } catch (e) {
      console.error(e);
      toast.error("Could not update the payment status. Try again.");
    }
  };

  // Handle Quick Listing Creation
  const handleCreateQuickListing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newListName.trim()) return;

    try {
      const docRef = await addDoc(collection(db, 'packingLists'), {
        ownerId: user.uid,
        ownerEmail: user.email,
        name: newListName,
        description: newListDetails || 'Marketplace Gear List',
        isTemplate: false,
        shareToken: Math.random().toString(36).substring(2, 15),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        status: 'Active',
        marketplaceEnabled: true,
        marketplacePrice: Number(newListPrice),
        marketplaceCurrency: newListCurrency,
        marketplaceDetails: newListDetails,
        securityDeposit: Number(newListDeposit),
        rentalStatus: 'awaiting_payment',
        category: newListCategory,
        transactionType: newListTransactionType,
        pickupType: newListPickupType,
        pickupLocationId: newListPickupLocationId,
        pickupCustomAddress: newListPickupCustomAddress,
        dropoffType: newListDropoffType,
        dropoffLocationId: newListDropoffLocationId,
        dropoffCustomAddress: newListDropoffCustomAddress
      });

      toast.success("Listing created.");
      setIsCreatingListing(false);
      setNewListName('');
      setNewListDetails('');
      setNewListPrice(0);
      setNewListDeposit(0);
      navigate(`/list/${docRef.id}`);
    } catch (error) {
      console.error("Error creating quick listing:", error);
      toast.error("Could not create the listing. Try again.");
    }
  };

  // Convert regular Packing List to Marketplace Listing
  const handleToggleMarketplace = async (list: PackingList, enabled: boolean) => {
    if (enabled && !list.marketplacePrice) {
      toast.error("Set a rental price before going live. Use Edit offer.");
      return;
    }
    try {
      let mainImageUrl = "";
      if (list.items && list.items.length > 0) {
        const itemWithImg = list.items.find(it => it.photoUrls && it.photoUrls.length > 0);
        if (itemWithImg) {
          mainImageUrl = itemWithImg.photoUrls[0];
        }
      }
      if (!mainImageUrl) {
        try {
          const itemsSnap = await getDocs(collection(db, 'packingLists', list.id, 'items'));
          const firstWithPhoto = itemsSnap.docs
            .map(d => d.data())
            .find(item => item.photoUrls && item.photoUrls.length > 0);
          if (firstWithPhoto && firstWithPhoto.photoUrls && firstWithPhoto.photoUrls.length > 0) {
            mainImageUrl = firstWithPhoto.photoUrls[0];
          }
        } catch (e) {
          console.warn("Could not fetch items to extract main image:", e);
        }
      }

      const listRef = doc(db, 'packingLists', list.id);
      await updateDoc(listRef, {
        marketplaceEnabled: enabled,
        marketplaceCurrency: list.marketplaceCurrency || user.activeMarketplaceCurrencies?.[0] || 'USD',
        updatedAt: new Date().toISOString(),
        ...(mainImageUrl ? { image: mainImageUrl } : {})
      });
      toast.success(enabled ? "Listing is live on the marketplace." : "Listing taken down.");
    } catch (error) {
      console.error("Error toggling marketplace listing:", error);
      toast.error("Could not update the listing. Try again.");
    }
  };

  // Opens the offer-editing modal, prefilled from an existing list (or blank price fields
  // for a list that has never been listed). Saving from here also publishes the listing.
  const openEditOfferModal = (list: PackingList) => {
    setEditPrice(list.marketplacePrice || 0);
    setEditDeposit(list.securityDeposit || 0);
    setEditDetails(list.marketplaceDetails || '');
    setEditCurrency(list.marketplaceCurrency || user.activeMarketplaceCurrencies?.[0] || 'USD');
    setEditCategory(list.category || 'cinema-cameras');
    setEditTransactionType(list.transactionType === 'Sale' ? 'sale' : 'rent');
    setEditPickupType(list.pickupType || 'preset');
    setEditPickupLocationId(list.pickupLocationId || '');
    setEditPickupCustomAddress(list.pickupCustomAddress || '');
    setEditDropoffType(list.dropoffType || 'preset');
    setEditDropoffLocationId(list.dropoffLocationId || '');
    setEditDropoffCustomAddress(list.dropoffCustomAddress || '');
    setEditImage(list.image || '');
    setEditVideoUrl((list as any).videoUrl || '');

    const listBrand = list.brand || '';
    const listModel = list.model || '';
    const listLensType = list.lensType || '';
    const listLensMount = list.lensMount || '';
    const listFocalLength = list.focalLength || '';
    const listMaxAperture = list.maxAperture || '';
    const listFormatCoverage = list.formatCoverage || '';
    const listFocusType = list.focusType || '';

    setEditBrand(listBrand);
    setEditModel(listModel);
    setEditLensType(listLensType);
    setEditLensMount(listLensMount);
    setEditFocalLength(listFocalLength);
    setEditMaxAperture(listMaxAperture);
    setEditFormatCoverage(listFormatCoverage);
    setEditFocusType(listFocusType);

    if (!listBrand || !listModel || !listLensType || !listLensMount || !listFocalLength || !listMaxAperture || !listFormatCoverage || !listFocusType) {
      getDocs(collection(db, 'packingLists', list.id, 'items')).then(itemsSnap => {
        const items = itemsSnap.docs.map(doc => doc.data() as any);
        const lensItem = items.find(it =>
          (it.aiLabel || '').toLowerCase().includes('lens') ||
          (it.category || '').toLowerCase().includes('lens') ||
          it.lensType || it.lensMount
        );
        if (lensItem) {
          if (!listBrand) setEditBrand(lensItem.brand || lensItem.name?.split(' ')?.[0] || '');
          if (!listModel) setEditModel(lensItem.model || lensItem.name || '');
          if (!listLensType) setEditLensType(lensItem.lensType || '');
          if (!listLensMount) setEditLensMount(lensItem.lensMount || '');
          if (!listFocalLength) setEditFocalLength(lensItem.focalLength || '');
          if (!listMaxAperture) setEditMaxAperture(lensItem.maxAperture || '');
          if (!listFormatCoverage) setEditFormatCoverage(lensItem.formatCoverage || '');
          if (!listFocusType) setEditFocusType(lensItem.focusType || '');
        }
      }).catch(err => console.warn("Failed to fetch sub-items for auto-population:", err));
    }

    setShowEditPriceModal(list);
  };

  // Handle Edit Price Form Save
  const handleSavePriceEdit = async () => {
    if (!showEditPriceModal) return;
    try {
      let mainImageUrl = "";
      if (showEditPriceModal.items && showEditPriceModal.items.length > 0) {
        const itemWithImg = showEditPriceModal.items.find(it => it.photoUrls && it.photoUrls.length > 0);
        if (itemWithImg) {
          mainImageUrl = itemWithImg.photoUrls[0];
        }
      }
      if (!mainImageUrl) {
        try {
          const itemsSnap = await getDocs(collection(db, 'packingLists', showEditPriceModal.id, 'items'));
          const firstWithPhoto = itemsSnap.docs
            .map(d => d.data())
            .find(item => item.photoUrls && item.photoUrls.length > 0);
          if (firstWithPhoto && firstWithPhoto.photoUrls && firstWithPhoto.photoUrls.length > 0) {
            mainImageUrl = firstWithPhoto.photoUrls[0];
          }
        } catch (e) {
          console.warn("Could not fetch items to extract main image during edit:", e);
        }
      }

      const listRef = doc(db, 'packingLists', showEditPriceModal.id);
      await updateDoc(listRef, {
        marketplaceEnabled: true,
        marketplacePrice: Number(editPrice),
        securityDeposit: Number(editDeposit),
        marketplaceDetails: editDetails,
        marketplaceCurrency: editCurrency,
        category: editCategory,
        transactionType: editTransactionType,
        pickupType: editPickupType,
        pickupLocationId: editPickupLocationId,
        pickupCustomAddress: editPickupCustomAddress,
        dropoffType: editDropoffType,
        dropoffLocationId: editDropoffLocationId,
        dropoffCustomAddress: editDropoffCustomAddress,
        image: editImage || mainImageUrl || "",
        videoUrl: editVideoUrl || "",
        brand: editBrand,
        model: editModel,
        lensType: editLensType,
        lensMount: editLensMount,
        focalLength: editFocalLength,
        maxAperture: editMaxAperture,
        formatCoverage: editFormatCoverage,
        focusType: editFocusType,
        updatedAt: new Date().toISOString()
      });
      toast.success("Offer saved.");
      setShowEditPriceModal(null);
    } catch (error) {
      console.error("Error saving price edit:", error);
      toast.error("Could not save your changes. Try again.");
    }
  };

  // Handle order transition
  const handleUpdateRentalStatus = async (listId: string, nextStatus: 'awaiting_payment' | 'awaiting_release' | 'released' | 'returned') => {
    try {
      const listRef = doc(db, 'packingLists', listId);
      await updateDoc(listRef, {
        rentalStatus: nextStatus,
        updatedAt: new Date().toISOString()
      });
      toast.success(`Booking marked ${nextStatus.replace(/_/g, ' ')}.`);
    } catch (error) {
      console.error("Error updating rental status:", error);
      toast.error("Could not update the booking. Try again.");
    }
  };

  const marketplaceActiveListings = lists.filter(l => l.marketplaceEnabled);
  const bookingRentals = lists.filter(l => l.marketplaceEnabled && l.bookingClientName);

  // Revenue analytics computes
  const totalListingsCount = marketplaceActiveListings.length;
  const activeBookingsCount = bookingRentals.filter(l => l.rentalStatus !== 'returned').length;
  const completedBookingsCount = bookingRentals.filter(l => l.rentalStatus === 'returned').length;
  const totalSettledRevenue = bookingRentals
    .filter(l => l.rentalStatus === 'released' || l.rentalStatus === 'returned')
    .reduce((acc, l) => acc + (l.marketplacePrice || 0), 0);

  const activeCurrencies = user.activeMarketplaceCurrencies || ['USD'];
  const currencySymbol = activeCurrencies[0] === 'FJD' ? 'FJ$' : '$';

  if (!isFeatureEnabled('marketplaceListings', user, adminSettings)) {
    return (
      <div className="mk mk__gate">
        <div className="mk__card mk__gate-card" style={{ maxWidth: '32rem' }}>
          <div className="mk__badge"><Lock size={24} /></div>
          <div>
            <h1 className="mk__h1" style={{ fontSize: '1.5rem' }}>Marketplace listings are not on your plan</h1>
            <p className="mk__lede">Upgrade to list gear for rent or sale and take booking requests.</p>
          </div>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '.625rem', textAlign: 'left' }}>
            <li style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}><Check size={16} style={{ flex: 'none', marginTop: '.2rem', color: 'var(--ok)' }} /><span><strong>Unlimited listings.</strong> Publish and manage as many rentals and sales as you like.</span></li>
            <li style={{ display: 'flex', gap: '.5rem', alignItems: 'flex-start' }}><Check size={16} style={{ flex: 'none', marginTop: '.2rem', color: 'var(--ok)' }} /><span><strong>Booking requests.</strong> Renters send dates and a deposit request; you confirm it.</span></li>
          </ul>
          <button type="button" onClick={() => navigate('/prices?plan=pro')} className="mk__btn mk__btn--primary">
            See plans
          </button>
        </div>
      </div>
    );
  }

  const tabs: { id: typeof activeSubTab; label: string; icon: React.ReactNode }[] = [
    { id: 'console', label: `My listings (${totalListingsCount})`, icon: <ShoppingBag size={14} /> },
    { id: 'bookings', label: `Sales and rentals (${bookingRentals.length})`, icon: <Calendar size={14} /> },
    { id: 'gear-bookings', label: `Reservations and links (${gearBookings.length})`, icon: <Calendar size={14} /> },
    { id: 'settings', label: 'Marketplace settings', icon: <Sliders size={14} /> },
  ];

  const btnSm: React.CSSProperties = { minHeight: '2.25rem', padding: '.375rem .875rem', fontSize: '.75rem' };

  return (
    <div className="mk" style={{ display: 'grid', gap: '1.75rem' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', justifyContent: 'space-between', gap: '1rem', paddingBottom: '1rem', borderBottom: '2px solid var(--ink)' }}>
        <div>
          <span className="mk__eyebrow">Marketplace</span>
          <h1 className="mk__h1" style={{ fontSize: 'clamp(1.75rem, 4vw, 2.5rem)' }}>Listings</h1>
          <p className="mk__lede">Manage your rentals and sales, booking requests, and marketplace settings.</p>
        </div>
        <button type="button" onClick={() => setIsCreatingListing(true)} className="mk__btn mk__btn--primary">
          <Plus size={16} />
          <span>Create listing</span>
        </button>
      </header>

      <div style={{ overflowX: 'auto' }}>
        <div className="mk-browse__switch" style={{ width: 'max-content' }}>
          {tabs.map(t => (
            <button key={t.id} type="button" aria-pressed={activeSubTab === t.id} onClick={() => setActiveSubTab(t.id)} style={{ display: 'inline-flex', alignItems: 'center', gap: '.375rem', whiteSpace: 'nowrap' }}>
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={activeSubTab}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.12 }}
          style={{ display: 'grid', gap: '1.75rem' }}
        >
          {/* TAB 1: Listings Console */}
          {activeSubTab === 'console' && (
            <div style={{ display: 'grid', gap: '1.75rem' }}>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: 'Live listings', value: totalListingsCount },
                  { label: 'Active rentals', value: activeBookingsCount },
                  { label: 'Completed rentals', value: completedBookingsCount },
                  { label: 'Settled value', value: `${currencySymbol}${totalSettledRevenue.toLocaleString()}` },
                ].map((stat, i) => (
                  <div key={i} className="mk__card" style={{ padding: '1rem 1.25rem' }}>
                    <div className="mk__label">{stat.label}</div>
                    <div className="mk-price" style={{ marginTop: '.25rem' }}>{stat.value}</div>
                  </div>
                ))}
              </div>

              <div className="mk__note">
                <strong>Two ways to list.</strong> Create a packing list here made for hiring out, or open one of your existing packing lists below and switch it live. Renters can book anything that is live.
              </div>

              <div>
                <div className="mk-rail__head" style={{ marginTop: 0 }}>
                  <h3 className="mk-rail__title" style={{ fontSize: '1rem' }}>Your packing lists</h3>
                </div>

                {loading ? (
                  <div className="mk-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(16rem, 1fr))' }}>
                    {[1, 2, 3].map(i => <div key={i} className="mk-item" style={{ height: '11rem', cursor: 'default' }} />)}
                  </div>
                ) : lists.length === 0 ? (
                  <div className="mk-grid"><div className="mk-empty">No packing lists yet. Create one to offer it for rent or sale.</div></div>
                ) : (
                  <div className="mk-grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(18rem, 1fr))' }}>
                    {lists.map((list) => {
                      const isMarketActive = list.marketplaceEnabled;
                      return (
                        <div key={list.id} className="mk__card" style={{ display: 'flex', flexDirection: 'column', ...(isMarketActive ? { boxShadow: '4px 4px 0 var(--ok)' } : {}) }}>
                          <div style={{ padding: '1.125rem', display: 'grid', gap: '.75rem', flex: 1 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem' }}>
                              <span className="mk__tag" style={isMarketActive ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' } : undefined}>
                                {isMarketActive ? 'Live' : 'Private'}
                              </span>
                              <span className="mk__label" style={{ textTransform: 'none' }}>Version {list.version || 1}</span>
                            </div>

                            <div>
                              <h4 className="mk__value" style={{ fontSize: '1.0625rem', fontWeight: 700 }}>{list.name}</h4>
                              <p className="mk__label" style={{ textTransform: 'none', marginTop: '.25rem' }}>
                                {list.description || 'No description.'}
                              </p>
                            </div>

                            {isMarketActive && (
                              <dl className="mk__note" style={{ display: 'grid', gap: '.375rem', margin: 0 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}>
                                  <dt>Rate</dt>
                                  <dd style={{ margin: 0, fontWeight: 700, color: 'var(--ink)' }}>
                                    {list.marketplacePrice ? `${getCurrencySymbol(list.marketplaceCurrency)}${list.marketplacePrice} / day` : 'Not set'}
                                  </dd>
                                </div>
                                {!!list.securityDeposit && (
                                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}>
                                    <dt>Deposit</dt>
                                    <dd style={{ margin: 0, fontWeight: 700, color: 'var(--ink)' }}>{getCurrencySymbol(list.marketplaceCurrency)}{list.securityDeposit}</dd>
                                  </div>
                                )}
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}>
                                  <dt>Pickup</dt>
                                  <dd style={{ margin: 0, fontWeight: 700, color: 'var(--ink)', textAlign: 'right' }}>
                                    {list.pickupType === 'custom' ? (list.pickupCustomAddress || 'Custom site') : pointName(list.pickupLocationId)}
                                  </dd>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '.5rem' }}>
                                  <dt>Drop-off</dt>
                                  <dd style={{ margin: 0, fontWeight: 700, color: 'var(--ink)', textAlign: 'right' }}>
                                    {list.dropoffType === 'custom' ? (list.dropoffCustomAddress || 'Custom site') : pointName(list.dropoffLocationId)}
                                  </dd>
                                </div>
                              </dl>
                            )}
                          </div>

                          <div style={{ display: 'flex', gap: '.5rem', padding: '.75rem 1.125rem', borderTop: '2px solid var(--ink)', background: 'var(--tape)' }}>
                            <button
                              type="button"
                              className={isMarketActive ? 'mk__btn' : 'mk__btn mk__btn--primary'}
                              style={{ ...btnSm, flex: 1 }}
                              onClick={() => {
                                if (isMarketActive) {
                                  handleToggleMarketplace(list, false);
                                } else if (list.marketplacePrice) {
                                  handleToggleMarketplace(list, true);
                                } else {
                                  // No price set yet: open the offer form instead of publishing with an invented price.
                                  openEditOfferModal(list);
                                }
                              }}
                            >
                              {isMarketActive ? 'Take down' : list.marketplacePrice ? 'Go live' : 'Set price and list'}
                            </button>

                            {isMarketActive ? (
                              <button type="button" onClick={() => openEditOfferModal(list)} className="mk__btn" style={btnSm}>Edit offer</button>
                            ) : (
                              <Link to={`/list/${list.id}`} className="mk__btn" style={btnSm}>View items</Link>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: Sales & Rental Bookings */}
          {activeSubTab === 'bookings' && (
            <div style={{ display: 'grid', gap: '1.25rem' }}>
              <div className="mk-rail__head" style={{ marginTop: 0 }}>
                <h3 className="mk-rail__title" style={{ fontSize: '1rem' }}>Client bookings</h3>
                <span className="mk__label">{bookingRentals.length} {bookingRentals.length === 1 ? 'booking' : 'bookings'}</span>
              </div>

              {bookingRentals.length === 0 ? (
                <div className="mk-empty">No booking requests yet. They appear here when a renter books one of your live listings.</div>
              ) : (
                <div style={{ display: 'grid', gap: '1rem' }}>
                  {bookingRentals.map((item) => {
                    const statusStyle: React.CSSProperties =
                      item.rentalStatus === 'returned' ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' }
                      : item.rentalStatus === 'released' || item.rentalStatus === 'awaiting_release' ? { background: 'var(--hazard)', color: 'var(--ink)' }
                      : {};
                    const statusLabel = item.rentalStatus ? item.rentalStatus.replace(/_/g, ' ') : 'awaiting dispatch';
                    return (
                      <div key={item.id} className="mk__card" style={{ padding: '1.25rem' }}>
                        <div className="grid md:grid-cols-12 gap-5 items-start">
                          <div className="md:col-span-4" style={{ display: 'grid', gap: '.625rem' }}>
                            <span className="mk__tag" style={{ ...statusStyle, textTransform: 'capitalize', justifySelf: 'start' }}>{statusLabel}</span>
                            <div>
                              <h4 className="mk__value" style={{ fontSize: '1.0625rem', fontWeight: 700 }}>{item.name}</h4>
                              <p className="mk__label" style={{ textTransform: 'none', marginTop: '.125rem' }}>Listing {item.id}</p>
                            </div>
                            {item.bookingPaidAt && (
                              <p className="mk__label" style={{ textTransform: 'none', display: 'flex', alignItems: 'center', gap: '.375rem' }}>
                                <CheckCircle2 size={12} style={{ color: 'var(--ok)' }} />
                                Payment received {new Date(item.bookingPaidAt).toLocaleDateString()}
                              </p>
                            )}
                          </div>

                          <div className="md:col-span-4 mk__note" style={{ display: 'grid', gap: '.375rem' }}>
                            <span className="mk__label">Renter</span>
                            <p style={{ margin: 0, fontWeight: 700, color: 'var(--ink)' }}>{item.bookingClientName || 'Name not given'}</p>
                            <p style={{ margin: 0, wordBreak: 'break-all' }}>{item.bookingClientEmail || 'No email given'}</p>
                            {item.bookingClientSignature ? (
                              <div style={{ borderTop: '2px solid var(--concrete)', paddingTop: '.5rem' }}>
                                <span className="mk__label">Signed</span>
                                <p className="font-signature" style={{ margin: 0, color: 'var(--ok)', fontStyle: 'italic' }}>{item.bookingClientSignature}</p>
                              </div>
                            ) : (
                              <p style={{ margin: 0, borderTop: '2px solid var(--concrete)', paddingTop: '.5rem', display: 'flex', alignItems: 'center', gap: '.375rem' }}>
                                <AlertCircle size={12} /> Signature not received yet
                              </p>
                            )}
                          </div>

                          <div className="md:col-span-4" style={{ display: 'grid', gap: '.75rem', justifyItems: 'end', textAlign: 'right' }}>
                            <div>
                              <span className="mk__label">Rate</span>
                              <div className="mk-price">
                                {item.marketplacePrice ? `${getCurrencySymbol(item.marketplaceCurrency)}${item.marketplacePrice}` : 'Not set'}
                                {item.marketplacePrice ? <span> /day</span> : null}
                              </div>
                              {!!item.securityDeposit && (
                                <span className="mk__label" style={{ textTransform: 'none' }}>Deposit {getCurrencySymbol(item.marketplaceCurrency)}{item.securityDeposit}</span>
                              )}
                            </div>

                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.5rem', justifyContent: 'flex-end' }}>
                              {item.rentalStatus === 'awaiting_payment' && (
                                <button type="button" onClick={() => handleUpdateRentalStatus(item.id, 'awaiting_release')} className="mk__btn mk__btn--primary" style={btnSm}>
                                  Mark payment received
                                </button>
                              )}
                              {item.rentalStatus === 'awaiting_release' && (
                                <button type="button" onClick={() => handleUpdateRentalStatus(item.id, 'released')} className="mk__btn mk__btn--primary" style={btnSm}>
                                  Release gear
                                </button>
                              )}
                              {item.rentalStatus === 'released' && (
                                <button type="button" onClick={() => handleUpdateRentalStatus(item.id, 'returned')} className="mk__btn mk__btn--primary" style={btnSm}>
                                  Mark returned
                                </button>
                              )}
                              {item.rentalStatus === 'returned' && (
                                <span className="mk__tag" style={{ background: 'var(--ok-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' }}>
                                  <CheckCircle2 size={12} /> Returned
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 4: Gear Reservations & Customized Booking links */}
          {activeSubTab === 'gear-bookings' && (
            <div style={{ display: 'grid', gap: '1.75rem' }}>
              <div className="mk__card mk__panel mk__panel--dark" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
                <div style={{ maxWidth: '36rem' }}>
                  <h3 className="mk__h1" style={{ fontSize: 'clamp(1.25rem, 3vw, 1.75rem)' }}>Reservations and booking links</h3>
                  <p style={{ color: '#9AA1A6', fontSize: '.875rem', margin: '.5rem 0 0' }}>
                    Share booking links for your rentable gear, hold gear for a client in advance, and set the conditions renters must meet.
                  </p>
                </div>
                <button type="button" onClick={() => setIsReserveModalOpen(true)} className="mk__btn mk__btn--primary">
                  <Plus size={16} />
                  <span>Reserve gear</span>
                </button>
              </div>

              <div className="grid lg:grid-cols-12 gap-6">
                <div className="lg:col-span-8" style={{ display: 'grid', gap: '1.5rem', alignContent: 'start' }}>
                  <div className="mk__card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '.75rem' }}>
                      <div>
                        <h4 className="mk-rail__title" style={{ fontSize: '1rem' }}>Booking calendar</h4>
                        <p className="mk__label" style={{ textTransform: 'none', marginTop: '.125rem' }}>Days with gear on hold are outlined.</p>
                      </div>
                      <div className="mk-browse__switch" style={{ alignItems: 'center' }}>
                        <button
                          type="button"
                          aria-label="Previous month"
                          onClick={() => {
                            if (currentMonth === 0) {
                              setCurrentMonth(11);
                              setCurrentYear(prev => prev - 1);
                            } else {
                              setCurrentMonth(prev => prev - 1);
                            }
                          }}
                        >
                          <ChevronLeft size={14} />
                        </button>
                        <span className="mk__label" style={{ minWidth: '7.5rem', textAlign: 'center', color: 'var(--ink)', alignSelf: 'center' }}>
                          {["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][currentMonth]} {currentYear}
                        </span>
                        <button
                          type="button"
                          aria-label="Next month"
                          onClick={() => {
                            if (currentMonth === 11) {
                              setCurrentMonth(0);
                              setCurrentYear(prev => prev + 1);
                            } else {
                              setCurrentMonth(prev => prev + 1);
                            }
                          }}
                        >
                          <ChevronRight size={14} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <div className="grid grid-cols-7 gap-1 text-center mk__label" style={{ paddingBottom: '.5rem', borderBottom: '2px solid var(--concrete)' }}>
                        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d}>{d}</span>)}
                      </div>

                      <div className="grid grid-cols-7 gap-1" style={{ paddingTop: '.5rem' }}>
                        {Array(new Date(currentYear, currentMonth, 1).getDay()).fill(null).map((_, idx) => (
                          <div key={`blank-${idx}`} style={{ minHeight: '4rem' }} />
                        ))}

                        {Array.from({ length: new Date(currentYear, currentMonth + 1, 0).getDate() }, (_, i) => i + 1).map((dayNum) => {
                          const dayStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
                          const dayBookings = gearBookings.filter(b => dayStr >= b.startDate && dayStr <= b.endDate);
                          const isBooked = dayBookings.length > 0;

                          return (
                            <div
                              key={`day-${dayNum}`}
                              style={{
                                minHeight: '4rem',
                                padding: '.25rem .375rem',
                                border: `2px solid ${isBooked ? 'var(--hazard)' : 'var(--concrete)'}`,
                                borderRadius: 4,
                                background: isBooked ? 'var(--tape)' : '#fff',
                                display: 'flex',
                                flexDirection: 'column',
                                gap: '.125rem',
                                overflow: 'hidden',
                              }}
                            >
                              <span className="mk__label" style={{ color: isBooked ? 'var(--ink)' : undefined }}>{dayNum}</span>
                              {dayBookings.slice(0, 2).map((b, bIdx) => (
                                <div
                                  key={bIdx}
                                  title={`${b.clientName} booked: ${b.gearName}`}
                                  style={{ font: '600 .625rem/1.2 Barlow Semi Condensed, sans-serif', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                                >
                                  {b.clientName}: {b.gearName}
                                </div>
                              ))}
                              {dayBookings.length > 2 && (
                                <div className="mk__label" style={{ fontSize: '.625rem', textTransform: 'none' }}>+{dayBookings.length - 2} more</div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="mk__card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
                    <div>
                      <h4 className="mk-rail__title" style={{ fontSize: '1rem' }}>Reservations</h4>
                      <p className="mk__label" style={{ textTransform: 'none', marginTop: '.125rem' }}>Holds you made and reservations from clients.</p>
                    </div>

                    {gearBookings.length === 0 ? (
                      <div className="mk-empty" style={{ margin: 0 }}>No reservations yet.</div>
                    ) : (
                      <div style={{ display: 'grid', gap: '.75rem' }}>
                        {gearBookings.map((booking) => (
                          <div key={booking.id} className="mk__note" style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '.75rem', background: '#fff', borderColor: 'var(--ink)' }}>
                            <div style={{ display: 'grid', gap: '.5rem', minWidth: 0, flex: 1 }}>
                              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '.5rem' }}>
                                <span
                                  className="mk__tag"
                                  style={booking.paymentStatus === 'Deposit Paid' ? { background: 'var(--ok-bg)', borderColor: 'var(--ok)', color: 'var(--ok)' } : undefined}
                                >
                                  {booking.paymentStatus}
                                </span>
                                <span className="mk__label" style={{ textTransform: 'none' }}>{booking.startDate} to {booking.endDate}</span>
                              </div>

                              <div>
                                <h5 className="mk__value" style={{ fontWeight: 700 }}>{booking.gearName}</h5>
                                <p style={{ margin: '.125rem 0 0' }}>
                                  <strong style={{ color: 'var(--ink)' }}>{booking.clientName}</strong>
                                  {booking.clientEmail ? ` · ${booking.clientEmail}` : ''}
                                  {booking.clientPhone ? ` · ${booking.clientPhone}` : ''}
                                </p>
                              </div>

                              {booking.pickupDropoff && (
                                <div style={{ display: 'grid', gap: '.25rem', borderTop: '2px dashed var(--concrete)', paddingTop: '.5rem' }}>
                                  <div>
                                    <strong style={{ color: 'var(--ink)' }}>Pickup:</strong>{' '}
                                    {booking.pickupDropoff.pickupType === 'preset'
                                      ? (booking.pickupDropoff.pickupLabel || 'Saved location')
                                      : booking.pickupDropoff.pickupCustomAddress || 'Custom place'}
                                    {booking.pickupDropoff.pickupTimeSlot ? ` (${booking.pickupDropoff.pickupTimeSlot})` : ''}
                                  </div>
                                  <div>
                                    <strong style={{ color: 'var(--ink)' }}>Drop-off:</strong>{' '}
                                    {booking.pickupDropoff.dropoffType === 'preset'
                                      ? (booking.pickupDropoff.dropoffLabel || 'Saved location')
                                      : booking.pickupDropoff.dropoffCustomAddress || 'Custom place'}
                                    {booking.pickupDropoff.dropoffTimeSlot ? ` (${booking.pickupDropoff.dropoffTimeSlot})` : ''}
                                  </div>
                                  <div>
                                    <strong style={{ color: 'var(--ink)' }}>Distance:</strong>{' '}
                                    {booking.pickupDropoff.distanceKm > 0 ? `${booking.pickupDropoff.distanceKm} km` : 'Arranged with renter'}
                                  </div>
                                  {booking.pickupDropoff.pickupNotes && <div>Pickup note: {booking.pickupDropoff.pickupNotes}</div>}
                                  {booking.pickupDropoff.dropoffNotes && <div>Drop-off note: {booking.pickupDropoff.dropoffNotes}</div>}
                                </div>
                              )}

                              {booking.customConditions && booking.customConditions.length > 0 && (
                                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.25rem' }}>
                                  {booking.customConditions.map((cond: string, cIdx: number) => (
                                    <span key={cIdx} className="mk__tag" style={{ fontSize: '.6875rem', padding: '.0625rem .5rem' }}>{cond}</span>
                                  ))}
                                </div>
                              )}

                              <ReservationCharges booking={booking} ownerUid={user.uid} />
                            </div>

                            <div style={{ display: 'flex', alignItems: 'flex-start', gap: '.5rem' }}>
                              {booking.frilensa?.stage && (
                                <span className="mk__tag" title="Where this rental is in Frilensa" style={{ fontSize: '.6875rem' }}>
                                  {frilensaStageLabel(booking.frilensa.stage)}
                                </span>
                              )}
                              {booking.frilensaQuote?.number ? (
                                <>
                                  <span className="mk__tag" title="Quote in Frilensa" style={{ fontSize: '.6875rem' }}>
                                    Quote {booking.frilensaQuote.number} in Frilensa
                                  </span>
                                  {booking.frilensaQuote.appUrl && (
                                    <a href={booking.frilensaQuote.appUrl} target="_blank" rel="noopener noreferrer" className="mk__btn" style={btnSm}>
                                      Review and send in Frilensa
                                    </a>
                                  )}
                                </>
                              ) : (
                                <button
                                  type="button"
                                  disabled={quotingBookingId === booking.id}
                                  onClick={() => handleQuoteInFrilensa(booking.id)}
                                  className="mk__btn"
                                  style={btnSm}
                                >
                                  {quotingBookingId === booking.id ? 'Creating quote' : 'Quote in Frilensa'}
                                </button>
                              )}
                              {booking.paymentStatus !== 'Free' && (
                                <button type="button" onClick={() => handleToggleDepositPayment(booking)} className="mk__btn" style={btnSm}>
                                  {booking.paymentStatus === 'Deposit Paid' ? 'Mark unpaid' : 'Mark paid'}
                                </button>
                              )}
                              <button type="button" onClick={() => handleDeleteBooking(booking.id)} className="mk__btn" style={{ ...btnSm, padding: '.375rem .625rem' }} title="Cancel reservation" aria-label="Cancel reservation">
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-4" style={{ display: 'grid', gap: '1.5rem', alignContent: 'start' }}>
                  <div className="mk__card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
                    <div>
                      <h4 className="mk-rail__title" style={{ fontSize: '1rem' }}>Booking links</h4>
                      <p className="mk__label" style={{ textTransform: 'none', marginTop: '.125rem' }}>Copy a link to send a renter straight to the booking form.</p>
                    </div>

                    {userGear.filter(item => item.secondaryCategories?.includes('Rentable') || item.isAvailableForRent).length === 0 ? (
                      <div className="mk-empty" style={{ margin: 0, padding: '1.25rem' }}>No rentable gear yet. Mark an item as rentable in its Edit gear form.</div>
                    ) : (
                      <div style={{ display: 'grid', gap: '.75rem' }}>
                        {userGear.filter(item => item.secondaryCategories?.includes('Rentable') || item.isAvailableForRent).map((item) => {
                          const link = `${window.location.origin}/#/gear/${item.id}?book=true`;
                          return (
                            <div key={item.id} className="mk__note" style={{ display: 'grid', gap: '.5rem' }}>
                              <div>
                                <h5 className="mk__value" style={{ fontWeight: 700 }}>{item.brand} {item.model || item.name}</h5>
                                <p style={{ margin: '.125rem 0 0' }}>
                                  {item.rentalPrice ? `${item.currency || '$'}${item.rentalPrice}/day` : 'Price not set'}
                                  {item.rentalHourlyPrice ? ` · ${item.currency || '$'}${item.rentalHourlyPrice}/hr` : ''}
                                </p>
                              </div>
                              <div style={{ display: 'flex', gap: '.375rem' }}>
                                <input
                                  type="text"
                                  readOnly
                                  value={link}
                                  aria-label={`Booking link for ${item.name}`}
                                  onClick={(e) => (e.target as HTMLInputElement).select()}
                                  className="bk__input"
                                  style={{ flex: 1, minWidth: 0, minHeight: '2.25rem', fontSize: '.75rem' }}
                                />
                                <button
                                  type="button"
                                  onClick={() => { navigator.clipboard.writeText(link); toast.success('Booking link copied.'); }}
                                  className="mk__btn mk__btn--primary"
                                  style={btnSm}
                                >
                                  <Copy size={12} />
                                  <span>Copy</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <OwnerPickupPoints user={user} adminSettings={adminSettings} />

                  <div className="mk__card" style={{ padding: '1.25rem', display: 'grid', gap: '1rem' }}>
                    <div>
                      <h4 className="mk-rail__title" style={{ fontSize: '1rem' }}>Booking conditions</h4>
                      <p className="mk__label" style={{ textTransform: 'none', marginTop: '.125rem' }}>Things a renter must meet before reserving your gear.</p>
                    </div>

                    <div style={{ display: 'flex', gap: '.5rem' }}>
                      <input
                        type="text"
                        placeholder="e.g. Valid driver licence"
                        aria-label="New booking condition"
                        value={newCondition}
                        onChange={(e) => setNewCondition(e.target.value)}
                        onKeyDown={(e) => { if (e.key === 'Enter') handleAddCondition(); }}
                        className="bk__input"
                        style={{ flex: 1, minWidth: 0, minHeight: '2.25rem' }}
                      />
                      <button type="button" onClick={handleAddCondition} className="mk__btn" style={btnSm}>Add</button>
                    </div>

                    {customConditions.length > 0 && (
                      <div style={{ display: 'grid', gap: '.5rem' }}>
                        {customConditions.map((cond, idx) => (
                          <div key={idx} className="mk__note" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '.5rem', padding: '.5rem .75rem' }}>
                            <span style={{ color: 'var(--ink)', fontWeight: 600 }}>{cond}</span>
                            <button type="button" onClick={() => handleDeleteCondition(idx)} aria-label={`Remove ${cond}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-soft)' }}>
                              <X size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: Marketplace settings */}
          {activeSubTab === 'settings' && (
            <div className="mk__card" style={{ padding: '1.5rem', display: 'grid', gap: '1.5rem' }}>
              <div>
                <h3 className="mk-rail__title">Marketplace settings</h3>
                <p className="mk__lede">The currencies you accept for rentals and sales are set on your profile.</p>
              </div>

              <div className="grid md:grid-cols-2 gap-6">
                <div style={{ display: 'grid', gap: '1rem', alignContent: 'start' }}>
                  <div className="mk__spec-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                    <div>
                      <div className="mk__label">Country</div>
                      <div className="mk__value">{user.country || 'Not set'}</div>
                    </div>
                    <div>
                      <div className="mk__label">Currencies</div>
                      <div className="mk__value">{activeCurrencies.join(', ')}</div>
                    </div>
                  </div>
                  <button type="button" onClick={() => navigate('/profile')} className="mk__btn" style={{ justifySelf: 'start' }}>
                    Edit currencies and deposit default
                  </button>
                </div>

                <div className="mk__note" style={{ display: 'grid', gap: '.75rem' }}>
                  <h4 className="mk__label" style={{ color: 'var(--ink)' }}>How payment and deposits work</h4>
                  <p style={{ margin: 0 }}>
                    Packer Tools does not process payment or hold a deposit for you. A booking request shows the deposit set by the platform's deposit policy (or your own figure, if the admin lets owners set one — see Rental Marketplace Settings on your profile). You collect payment and the deposit directly from the renter, and mark it received when you take it.
                  </p>
                  <p style={{ margin: 0 }}>Tip: photograph gear before it goes out, so its condition is on record if something comes back damaged.</p>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      {/* MODAL 1: Create Listing Details Dialog */}
      <AnimatePresence>
        {isCreatingListing && (
          <ModalShell title="New listing" onClose={() => setIsCreatingListing(false)}>
            <form onSubmit={handleCreateQuickListing} style={{ display: 'grid', gap: '1rem' }}>
              <Field label="Packing list name">
                <input className="bk__input" type="text" required placeholder="e.g. Sony FX3 cinema core package" value={newListName} onChange={(e) => setNewListName(e.target.value)} />
              </Field>

              <div className="mk__form-grid">
                <Field label="Rental price per day">
                  <input className="bk__input" type="number" min="1" required value={newListPrice} onChange={(e) => setNewListPrice(Number(e.target.value))} />
                </Field>
                <Field label="Security deposit">
                  <input className="bk__input" type="number" min="0" required value={newListDeposit} onChange={(e) => setNewListDeposit(Number(e.target.value))} />
                </Field>
              </div>

              <Field label="Currency">
                <select className="bk__input" value={newListCurrency} onChange={(e) => setNewListCurrency(e.target.value)}>
                  {activeCurrencies.map(code => <option key={code} value={code}>{code}</option>)}
                </select>
              </Field>

              <div className="mk__form-grid">
                <Field label="Category">
                  <select className="bk__input" value={newListCategory} onChange={(e) => setNewListCategory(e.target.value)}>
                    {CATEGORY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Offer type">
                  <select className="bk__input" value={newListTransactionType} onChange={(e) => setNewListTransactionType(e.target.value as any)}>
                    <option value="rent">Rent out</option>
                    <option value="sale">Sell outright</option>
                  </select>
                </Field>
              </div>

              <RouteFields
                points={pickupChoices.points}
                pickup={{ type: newListPickupType, locationId: newListPickupLocationId, address: newListPickupCustomAddress, setType: setNewListPickupType, setLocationId: setNewListPickupLocationId, setAddress: setNewListPickupCustomAddress }}
                dropoff={{ type: newListDropoffType, locationId: newListDropoffLocationId, address: newListDropoffCustomAddress, setType: setNewListDropoffType, setLocationId: setNewListDropoffLocationId, setAddress: setNewListDropoffCustomAddress }}
              />

              <Field label="Description">
                <textarea className="bk__input" rows={3} style={{ resize: 'vertical' }} placeholder="Condition, included lenses, cases or batteries" value={newListDetails} onChange={(e) => setNewListDetails(e.target.value)} />
              </Field>

              <div style={{ display: 'flex', gap: '.75rem' }}>
                <button type="button" onClick={() => setIsCreatingListing(false)} className="mk__btn" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" className="mk__btn mk__btn--primary" style={{ flex: 1 }}>Publish listing</button>
              </div>
            </form>
          </ModalShell>
        )}

        {/* MODAL 2: Edit Listing Price Override Dialog */}
        {showEditPriceModal && (
          <ModalShell title="Edit offer" onClose={() => setShowEditPriceModal(null)}>
            <div style={{ display: 'grid', gap: '1rem' }}>
              <div className="mk__form-grid">
                <Field label="Price per day">
                  <input className="bk__input" type="number" min="1" required value={editPrice} onChange={(e) => setEditPrice(Number(e.target.value))} />
                </Field>
                <Field label="Deposit">
                  <input className="bk__input" type="number" required value={editDeposit} onChange={(e) => setEditDeposit(Number(e.target.value))} />
                </Field>
              </div>

              <Field label="Currency">
                <select className="bk__input" value={editCurrency} onChange={(e) => setEditCurrency(e.target.value)}>
                  {activeCurrencies.map(code => <option key={code} value={code}>{code}</option>)}
                </select>
              </Field>

              <div className="mk__form-grid">
                <Field label="Category">
                  <select className="bk__input" value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>
                    {CATEGORY_OPTIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Offer type">
                  <select className="bk__input" value={editTransactionType} onChange={(e) => setEditTransactionType(e.target.value as any)}>
                    <option value="rent">Rent out</option>
                    <option value="sale">Sell outright</option>
                  </select>
                </Field>
              </div>

              <RouteFields
                points={pickupChoices.points}
                pickup={{ type: editPickupType, locationId: editPickupLocationId, address: editPickupCustomAddress, setType: setEditPickupType, setLocationId: setEditPickupLocationId, setAddress: setEditPickupCustomAddress }}
                dropoff={{ type: editDropoffType, locationId: editDropoffLocationId, address: editDropoffCustomAddress, setType: setEditDropoffType, setLocationId: setEditDropoffLocationId, setAddress: setEditDropoffCustomAddress }}
              />

              <div className="mk__form-grid">
                <Field label="Photo URL">
                  <input className="bk__input" type="text" placeholder="https://…" value={editImage} onChange={(e) => setEditImage(e.target.value)} />
                </Field>
                <Field label="Intro video URL">
                  <input className="bk__input" type="text" placeholder="YouTube embed or mp4 link" value={editVideoUrl} onChange={(e) => setEditVideoUrl(e.target.value)} />
                </Field>
              </div>

              <div className="mk__form-grid">
                <Field label="Brand">
                  <input className="bk__input" type="text" placeholder="e.g. Cooke, Canon" value={editBrand} onChange={(e) => setEditBrand(e.target.value)} />
                </Field>
                <Field label="Model">
                  <input className="bk__input" type="text" placeholder="e.g. S4/i prime, 50mm f/1.2" value={editModel} onChange={(e) => setEditModel(e.target.value)} />
                </Field>
              </div>

              {/* Lens specs, only when the listing looks like a lens */}
              {(() => {
                const titleStr = (showEditPriceModal?.name || '').toLowerCase();
                const catStr = (editCategory || showEditPriceModal?.category || '').toLowerCase();
                const brandStr = (editBrand || showEditPriceModal?.brand || '').toLowerCase();
                const modelStr = (editModel || showEditPriceModal?.model || '').toLowerCase();

                const isLens =
                  Boolean(editLensType || editLensMount || editFocalLength || editMaxAperture || editFormatCoverage || editFocusType) ||
                  catStr.includes('lens') || catStr.includes('optics') || catStr.includes('prime') || catStr.includes('zoom') ||
                  /\b(lens|lenses|optics|prime|zoom|anamorphic|cine prime|cine zoom)\b/.test(`${titleStr} ${brandStr} ${modelStr}`);

                if (!isLens) return null;

                return (
                  <fieldset className="mk__note" style={{ display: 'grid', gap: '.75rem', margin: 0 }}>
                    <legend className="mk__label" style={{ padding: '0 .375rem' }}>Lens specs</legend>
                    <div className="mk__form-grid">
                      <Field label="Lens type">
                        <select className="bk__input" value={editLensType} onChange={(e) => setEditLensType(e.target.value)}>
                          <option value="">Select type</option>
                          <option value="Prime">Prime</option>
                          <option value="Zoom">Zoom</option>
                          <option value="Anamorphic">Anamorphic prime</option>
                          <option value="Anamorphic Zoom">Anamorphic zoom</option>
                          <option value="Macro">Macro</option>
                          <option value="Cine Prime">Cine prime</option>
                          <option value="Cine Zoom">Cine zoom</option>
                        </select>
                      </Field>
                      <Field label="Lens mount">
                        <select className="bk__input" value={editLensMount} onChange={(e) => setEditLensMount(e.target.value)}>
                          <option value="">Select mount</option>
                          <option value="PL">Arri PL</option>
                          <option value="EF">Canon EF</option>
                          <option value="RF">Canon RF</option>
                          <option value="E-Mount">Sony E</option>
                          <option value="L-Mount">L-mount (Leica/Panasonic/Sigma)</option>
                          <option value="F-Mount">Nikon F</option>
                          <option value="Z-Mount">Nikon Z</option>
                          <option value="X-Mount">Fujifilm X</option>
                          <option value="MFT">Micro Four Thirds</option>
                          <option value="M-Mount">Leica M</option>
                        </select>
                      </Field>
                    </div>
                    <div className="mk__form-grid">
                      <Field label="Focal length">
                        <input className="bk__input" type="text" placeholder="e.g. 50mm, 24-70mm" value={editFocalLength} onChange={(e) => setEditFocalLength(e.target.value)} />
                      </Field>
                      <Field label="Max aperture">
                        <input className="bk__input" type="text" placeholder="e.g. T1.5, f/2.8" value={editMaxAperture} onChange={(e) => setEditMaxAperture(e.target.value)} />
                      </Field>
                    </div>
                    <div className="mk__form-grid">
                      <Field label="Format coverage">
                        <select className="bk__input" value={editFormatCoverage} onChange={(e) => setEditFormatCoverage(e.target.value)}>
                          <option value="">Select coverage</option>
                          <option value="Full Frame">Full frame (35mm)</option>
                          <option value="Super 35">Super 35 (APS-C)</option>
                          <option value="Large Format">Large format / VistaVision</option>
                          <option value="Medium Format">Medium format</option>
                          <option value="Micro Four Thirds">Micro Four Thirds</option>
                        </select>
                      </Field>
                      <Field label="Focus type">
                        <select className="bk__input" value={editFocusType} onChange={(e) => setEditFocusType(e.target.value)}>
                          <option value="">Select focus</option>
                          <option value="Manual Only">Manual focus</option>
                          <option value="Autofocus">Autofocus</option>
                          <option value="Cine Focus">Cine follow-focus geared</option>
                        </select>
                      </Field>
                    </div>
                  </fieldset>
                );
              })()}

              <Field label="Description">
                <textarea className="bk__input" rows={3} style={{ resize: 'vertical' }} value={editDetails} onChange={(e) => setEditDetails(e.target.value)} />
              </Field>

              <div style={{ display: 'flex', gap: '.75rem' }}>
                <button type="button" onClick={() => setShowEditPriceModal(null)} className="mk__btn" style={{ flex: 1 }}>Cancel</button>
                <button type="button" onClick={handleSavePriceEdit} className="mk__btn mk__btn--primary" style={{ flex: 1 }}>Save changes</button>
              </div>
            </div>
          </ModalShell>
        )}

        {/* MODAL 3: Reserve Gear In Advance Manual Form */}
        {isReserveModalOpen && (
          <ModalShell title="Reserve gear" onClose={() => setIsReserveModalOpen(false)}>
            <form onSubmit={handleSaveManualReservation} style={{ display: 'grid', gap: '1rem' }}>
              <Field label="Gear to reserve">
                <select className="bk__input" required value={selectedGearId} onChange={(e) => setSelectedGearId(e.target.value)}>
                  <option value="">Choose a rentable item</option>
                  {userGear.filter(g => g.secondaryCategories?.includes('Rentable') || g.isAvailableForRent).map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.brand} {g.model || g.name} ({g.rentalPrice ? `${g.currency || '$'}${g.rentalPrice}/day` : 'price not set'})
                    </option>
                  ))}
                </select>
              </Field>

              <Field label="Client name">
                <input className="bk__input" type="text" required placeholder="e.g. John Doe or Fiji Film Crew" value={clientName} onChange={(e) => setClientName(e.target.value)} />
              </Field>

              <div className="mk__form-grid">
                <Field label="Client email (optional)">
                  <input className="bk__input" type="email" placeholder="client@example.com" value={clientEmail} onChange={(e) => setClientEmail(e.target.value)} />
                </Field>
                <Field label="Client phone (optional)">
                  <input className="bk__input" type="text" placeholder="+679 123456" value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} />
                </Field>
              </div>

              <div className="mk__form-grid">
                <Field label="Start date">
                  <input className="bk__input" type="date" required value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </Field>
                <Field label="End date">
                  <input className="bk__input" type="date" required value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </Field>
              </div>

              <div style={{ display: 'grid', gap: '.375rem' }}>
                <span className="bk__label">Pickup and drop-off</span>
                <PickupDropoffWidget onChange={setPickupDropoffState} />
              </div>

              <div style={{ display: 'grid', gap: '.375rem' }}>
                <span className="bk__label">Reservation type</span>
                <div className="mk-days" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
                  {[
                    { key: 'free', label: 'Free hold' },
                    { key: 'deposit', label: 'Deposit' },
                    { key: 'custom', label: 'Custom' },
                  ].map((mode) => (
                    <button key={mode.key} type="button" aria-pressed={reservationType === mode.key} onClick={() => setReservationType(mode.key as any)}>
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              {reservationType === 'deposit' && (
                <label className="mk-addon">
                  <span>
                    <span className="mk__value" style={{ display: 'block' }}>Deposit already collected</span>
                    <span className="mk__label" style={{ textTransform: 'none' }}>Record only. Tick this if you have already taken the deposit from the renter.</span>
                  </span>
                  <input type="checkbox" checked={depositPaid} onChange={(e) => setDepositPaid(e.target.checked)} />
                </label>
              )}

              {customConditions.length > 0 && (
                <div style={{ display: 'grid', gap: '.375rem' }}>
                  <span className="bk__label">Conditions for this renter</span>
                  <div style={{ display: 'grid', gap: '.375rem', maxHeight: '9rem', overflowY: 'auto' }}>
                    {customConditions.map((cond) => {
                      const isSelected = selectedBookingConditions.includes(cond);
                      return (
                        <label key={cond} className="mk-addon" style={isSelected ? { borderColor: 'var(--ink)' } : undefined}>
                          <span style={{ fontWeight: 600 }}>{cond}</span>
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => setSelectedBookingConditions(prev => isSelected ? prev.filter(c => c !== cond) : [...prev, cond])}
                          />
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', gap: '.75rem' }}>
                <button type="button" onClick={() => setIsReserveModalOpen(false)} className="mk__btn" style={{ flex: 1 }}>Cancel</button>
                <button type="submit" className="mk__btn mk__btn--primary" style={{ flex: 1 }}>Create reservation</button>
              </div>
            </form>
          </ModalShell>
        )}
      </AnimatePresence>
    </div>
  );
}
