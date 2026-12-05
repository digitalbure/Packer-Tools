import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles, Cpu, Layers, Zap, CheckCircle2, CloudOff, Database, Smartphone, QrCode, Terminal, HelpCircle, UserCog, ArrowRightLeft, ShoppingBag, LogIn, UserPlus, Mail } from 'lucide-react';
import { APP_VERSION } from '../version';

interface WhatsNewModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function WhatsNewModal({ isOpen, onClose }: WhatsNewModalProps) {
  const [activeTab, setActiveTab] = useState<string>('all');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const releases = [
    {
      version: 'v6.39.0',
      tag: 'Latest',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Report Problems at Kiosk Returns',
      date: 'December 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Report damage when gear comes back',
          desc: "At kiosk check-in, the person returning gear can report damage, a missing part or cleaning for any item, and mark it as needing repair.",
          badge: 'New'
        },
        {
          title: 'Turn a report into a charge',
          desc: "Reports show on the reservation in Listings. Charge for one, or mark it as no charge. Every report is kept on the item's history.",
          badge: 'New'
        }
      ]
    },
    {
      version: 'v6.38.0',
      tag: 'Previous',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Payment Checks and After-Hire Charges',
      date: 'December 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'A warning before unpaid gear goes out',
          desc: "The kiosk and manual check-out show when an item's reservation isn't paid, from Frilensa or your own Mark paid, and ask you to confirm before releasing it.",
          badge: 'New'
        },
        {
          title: 'Charge for damage, missing items and late returns',
          desc: "Log a charge when you check gear in, or on the reservation in Listings, then put it on a draft invoice in Frilensa and send it from there.",
          badge: 'New'
        }
      ]
    },
    {
      version: 'v6.37.0',
      tag: 'Previous',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Billing With Frilensa',
      date: 'November 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Quotes and invoices through Frilensa',
          desc: "Connect Frilensa in Profile. Gear stays in step as you change it, rentals become draft quotes, and you send them from Frilensa.",
          badge: 'New'
        },
        {
          title: 'Rental status shows in Listings',
          desc: "Quoted, accepted and paid show on each rental, gear is held once a quote is accepted, and unavailable dates are refused up front.",
          badge: 'New'
        }
      ]
    },
    {
      version: 'v6.36.0',
      tag: 'Previous',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Invite by Email',
      date: 'November 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Type an email, send an invitation',
          desc: "Admins can enter one or more addresses and an optional note. Packer Tools adds them and emails each person a ready-made invitation.",
          badge: 'New'
        },
        {
          title: 'Every email uses the Packer Tools layout',
          desc: "Receipts, overdue and low-stock notices, alerts and newsletters now match the new design.",
          badge: 'Improved'
        }
      ]
    },
    {
      version: 'v6.35.0',
      tag: 'Previous',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Branded Emails',
      date: 'November 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Emails that look like Packer Tools',
          desc: "Verification codes, welcome, invitations and set-password emails now share one clear layout with the Packer Tools logo.",
          badge: 'New'
        },
        {
          title: 'Logo and version fixed in the email test',
          desc: "The test email now shows the logo and the real app version.",
          badge: 'Fix'
        }
      ]
    },
    {
      version: 'v6.34.0',
      tag: 'Previous',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Email Invites',
      date: 'November 2026',
      icon: Mail,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Invite people by email from the app',
          desc: "Beta invitations and organization invitations can now email the person a link, with a button to send it again.",
          badge: 'New'
        },
      ],
    },
    {
      version: 'v6.33.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Admin-Created Accounts',
      date: 'November 2026',
      icon: UserPlus,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Adding a user now creates a real account',
          desc: "Admins add someone by email and role; they receive a link to set their own password. No temporary passwords to share.",
          badge: 'Admin'
        },
        {
          title: 'Link manually added users to their accounts',
          desc: "Older manual profiles can be linked to the person's verified account so their role and plan carry over.",
          badge: 'Admin'
        },
      ],
    },
    {
      version: 'v6.32.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'See a Job Run in 3D',
      date: 'November 2026',
      icon: Layers,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'A scroll-through 3D tour of a job',
          desc: "Open /journey and scroll: a case of kit opens, comes apart, gets packed from a list, tagged, signed out at a kiosk, taken on the road and counted back in.",
          badge: 'New'
        },
        {
          title: 'Plain version if 3D is off or unavailable',
          desc: "If your device has reduced motion turned on or no WebGL, you get the same seven chapters as a simple page.",
          badge: 'Accessibility'
        },
      ],
    },
    {
      version: 'v6.31.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'My Listings, On Brand',
      date: 'November 2026',
      icon: ShoppingBag,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'The Listings console matches the rest of the marketplace',
          desc: "Listings, bookings, the calendar, reservations and all three dialogs are rebuilt on the same design, with plainer wording throughout.",
          badge: 'Design'
        },
        {
          title: 'Booking links open the booking form',
          desc: "Copied booking links now use the correct address and scroll straight to the booking form.",
          badge: 'Fix'
        },
      ],
    },
    {
      version: 'v6.30.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Seller Storefronts, On Brand',
      date: 'November 2026',
      icon: ShoppingBag,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Seller shop pages match the marketplace',
          desc: "Rebuilt on the same design as the browse page: listing cards, filter, and contact dialog.",
          badge: 'Design'
        },
        {
          title: 'Listing links from a shop page now open the listing',
          desc: "They pointed at a page that doesn't exist. Also removed the 'Verified Store' badge, which every shop showed without any check behind it.",
          badge: 'Fix'
        },
      ],
    },
    {
      version: 'v6.29.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Sign In With Email',
      date: 'November 2026',
      icon: LogIn,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Create an account or sign in with your email',
          desc: "You no longer need a Google account. Sign in or register with an email and password, and reset your password if you forget it. Google sign-in still works.",
          badge: 'New'
        },
        {
          title: 'Invitations and shared items need a verified email',
          desc: "Since anyone can now type any email when registering, invitations, bookings and shared inventories sent to an address only unlock once that address is verified. We email a link when you sign up.",
          badge: 'Security'
        },
      ],
    },
    {
      version: 'v6.28.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Marketplace, On Brand',
      date: 'September 2026',
      icon: ShoppingBag,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Marketplace matches the rest of Packer Tools now',
          desc: "Most of the browse page was generic dark cards bolted onto an otherwise distinctive design. Rebuilt the promo banners, filters, list view, curated rails, and both dialogs onto the same brand system the header and grid cards already used.",
          badge: 'Design'
        },
        {
          title: 'The “Book this” link now actually jumps to booking',
          desc: "A shareable link meant to open straight to the booking widget did nothing. It now scrolls you there.",
          badge: 'Fix'
        },
      ],
    },
    {
      version: 'v6.27.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Asset Transfer, Fixed & Extended',
      date: 'September 2026',
      icon: ArrowRightLeft,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Asset Transfer actually works now',
          desc: "The Enterprise Asset Transfer page existed but its recipient lookup and gear transfers were both silently broken. Rebuilt server-side so it actually moves ownership, with your selection re-verified against who really owns it before anything happens.",
          badge: 'Fix'
        },
        {
          title: 'Now transfers gear libraries and inventories too',
          desc: "Not just individual gear and packing lists. Transferring a gear library moves every item inside it along with it.",
          badge: 'Asset Transfer'
        },
        {
          title: 'Recipients just need an account, not an Enterprise plan',
          desc: "Sending a transfer still requires Enterprise. Receiving one doesn't.",
          badge: 'Asset Transfer'
        },
        {
          title: 'The confirmation step is honest now',
          desc: "It used to claim a PIN was emailed to you when nothing was ever sent. Replaced with a straightforward type-to-confirm step.",
          badge: 'Fix'
        },
      ],
    },
    {
      version: 'v6.26.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Custody & Sharing, Fixed',
      date: 'September 2026',
      icon: UserCog,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'The passport shows who an item is assigned to',
          desc: "Assigning an item to someone in Gear Library's Organizational Assignment widget didn't change what the public passport showed — it always displayed the account owner. It now shows the assigned person's name and photo instead, once someone's assigned.",
          badge: 'Fix'
        },
        {
          title: 'Inventory sharing now actually grants write access',
          desc: "Inviting someone as an inventory's 'editor,' sharing it with your whole org, or granting explicit editor access all let people see the inventory but silently failed on every edit. Fixed at the database level — those three paths can now actually write.",
          badge: 'Security fix'
        },
      ],
    },
    {
      version: 'v6.25.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Label Studio, Reworked',
      date: 'September 2026',
      icon: QrCode,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Printing from an item’s passport now pre-selects that item',
          desc: "Every other way into Label Studio already did this — the passport page's “Label Studio” button was the one that made you search and select the item again.",
          badge: 'Fix'
        },
        {
          title: 'Owner presets, remembered settings, a real template manager',
          desc: "Save named owner details for different departments or clients. Your stock, printer and layout choices are remembered instead of resetting every visit. All your saved templates are now listed with one-click load, rename, delete and publish.",
          badge: 'Label Studio'
        },
        {
          title: 'The studio is steps you jump between, not one long page',
          desc: "Items, Owner, Label & printer, and Edit template are tabs now — click any one at any time.",
          badge: 'Label Studio'
        },
      ],
    },
    {
      version: 'v6.24.1',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Create Gear Library, Fixed',
      date: 'September 2026',
      icon: Database,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Creating a new gear library actually works now',
          desc: "It's been failing with a permissions error since it was built — the database was never told anyone was allowed to use it. Fixed.",
          badge: 'Bug fix'
        },
      ],
    },
    {
      version: 'v6.24.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Pick More Than One Industry',
      date: 'September 2026',
      icon: CheckCircle2,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Onboarding’s industry step is real multi-select now',
          desc: "Run more than one kind of operation? Pick every industry that applies — picking a second one used to silently replace the first.",
          badge: 'Onboarding'
        },
      ],
    },
    {
      version: 'v6.23.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Inventory Privacy, Locked Down',
      date: 'September 2026',
      icon: Zap,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Custom inventories are private by default now',
          desc: "Every screen that shows your custom inventories now only ever asks for yours, ones shared with you, or ones your org can see — and the database itself now enforces it, not just the app's screens.",
          badge: 'Security'
        },
      ],
    },
    {
      version: 'v6.22.1',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Faster Dashboard Loads',
      date: 'September 2026',
      icon: Zap,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Dashboard loads fewer inventories you can’t see',
          desc: "The dashboard used to load every customer's custom inventories to figure out which ones were yours. It now asks for just yours, ones shared with you, and ones your org can see.",
          badge: 'Performance'
        },
      ],
    },
    {
      version: 'v6.22.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Every Upgrade Button Fixed',
      date: 'September 2026',
      icon: Zap,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Seven more broken upgrade buttons, fixed',
          desc: "Profile's AI token and Developer API gates, the marketplace listings paywall, and Organization's branding and member-invite gates all opened the same broken instant-upgrade dialog. They now open real, working checkout.",
          badge: 'Billing'
        },
      ],
    },
    {
      version: 'v6.21.1',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Upgrade Button Fixed',
      date: 'September 2026',
      icon: Zap,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'The dashboard’s Kiosk upgrade button actually upgrades now',
          desc: "It used to write your plan straight to the database from the browser, which your own security rules always rejected. It now takes you to a real checkout on the Pricing page.",
          badge: 'Billing'
        },
      ],
    },
    {
      version: 'v6.21.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Dashboard Cleanup',
      date: 'September 2026',
      icon: Sparkles,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Removed the fake industry sandboxes',
          desc: "The Construction, Automotive and Sports dashboard panels showed realistic-looking OSHA compliance scores, fleet dispatch and team rosters that were never real — nothing persisted, and taps just wrote made-up log lines. They're gone.",
          badge: 'Dashboard'
        },
      ],
    },
    {
      version: 'v6.20.0',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Straightforward Kiosk Pairing',
      date: 'September 2026',
      icon: QrCode,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Pairing a tablet actually works now',
          desc: "Rebuilt kiosk setup around the one flow that was always meant to work: the tablet shows a 6-digit code, you type it into Kiosk → Manage Pairing Keys. Removed the old \"Add Kiosk Device\" button, which generated a PIN that no device could ever use.",
          badge: 'Kiosk'
        },
        {
          title: 'Scan to pair',
          desc: 'A QR code on the Manage Pairing Keys tab opens the kiosk screen directly on a new tablet’s camera — no typing a URL by hand.',
          badge: 'Kiosk'
        },
      ],
    },
    {
      version: 'v6.19.1',
      tag: 'Stable',
      tagBg: 'bg-[#ff4f3a]/10 text-[#ff4f3a] border-[#ff4f3a]/20 dark:bg-[#ff4f3a]/20 dark:text-[#ff4f3a]',
      title: 'Claude Connector, Security Hardening, Safer Kiosk Check-outs & Working Email',
      date: 'September 2026',
      icon: Sparkles,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Connect Packer Tools to Claude',
          desc: 'Sign in with your own account and let Claude view and manage your gear library, packing lists and inventory sheets. Access is limited to your data, and you can revoke it any time. Admins get additional tools automatically.',
          badge: 'Claude Connector'
        },
        {
          title: 'Stronger Billing & Account Security',
          desc: 'Plans, seats and prices are now verified on the server. Payments are matched to your account, manual payments wait for admin approval, and outgoing email, sharing links and file fetching are protected against abuse.',
          badge: 'Security'
        },
        {
          title: 'Safer Kiosk Check-out & Check-in',
          desc: 'Gear can no longer be issued twice when two tablets scan at once, check-outs and returns are recorded consistently, order fulfilment rolls back cleanly, and scanning is faster.',
          badge: 'Kiosk'
        },
        {
          title: 'Reliable Receipt Emails',
          desc: 'Kiosk hand-over receipts now send correctly, replies go to your team, and delivery problems are reported instead of silently ignored.',
          badge: 'Email'
        },
        {
          title: 'More Reliable Server Sync',
          desc: 'Fixed the server connecting to the wrong database, which affected billing, webhooks and share pages. Also added automated checks that run on every change.',
          badge: 'Reliability'
        },
        {
          title: 'New Label Studio',
          desc: 'Select gear anywhere in the app and print labels that fill themselves in. The best layout is chosen for each item, with Property of, Return to, case and cable labels, real barcodes, and owner details. Codes are checked for scannability before you print.',
          badge: 'Labels'
        },
        {
          title: 'A New Home Page',
          desc: 'The public home page has been rebuilt around how crews actually work: an interactive open case, the check-out kiosk, every module, who uses it, and live plan pricing.',
          badge: 'Website'
        },
        {
          title: 'Live Version Display',
          desc: 'The version shown throughout the app (sidebar, footer, profile and admin screens) now always matches the installed release.',
          badge: 'Polish'
        }
      ]
    },
    {
      version: 'v6.0.1',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Multi-Library Switcher, Dedicated Equipment Depots & Fluid Cross-Module Asset Flow',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Multi-Library Switcher & Depot Hub',
          desc: 'Create, edit, delete, and switch seamlessly between multiple named Gear Libraries / Depots (e.g. Cinema Depot, Stage B Vault, Mobile Audio Unit, Staging Warehouse). Each depot features custom color badges, physical bay locations, and auto-aggregated item counts and valuation stats.',
          badge: 'Multi-Library Hub'
        },
        {
          title: 'Batch Depot Reassignment',
          desc: 'Multi-select equipment items in Select Mode and assign them to any library depot with a single click via Firestore WriteBatch processing.',
          badge: 'Batch Operations'
        },
        {
          title: 'Direct Depot Manifest Push',
          desc: 'Push all equipment in any dedicated depot directly into an existing or new packing list manifest or inventory sheet with automated item pre-selection.',
          badge: 'Manifest Workflow'
        },
        {
          title: 'Standardized Terminology & Actions',
          desc: 'Standardized unified "Add to List" and "Add to Group" actions and terminology across Gear Libraries, Inventories, and Manifests, enabling frictionless cross-module gear movement.',
          badge: 'UX Polish'
        },
        {
          title: 'Knowledge Base Expansion',
          desc: 'Added in-depth user guides to the Help Center covering multi-library fleet partitioning, depot switching, and cross-module asset routing.',
          badge: 'Documentation'
        }
      ]
    },
    {
      version: 'v6.0.0',
      tag: 'Major Release',
      tagBg: 'bg-indigo-500/10 text-indigo-600 border-indigo-500/20 dark:bg-indigo-500/20 dark:text-indigo-300',
      title: 'Major Architecture Upgrade & Extended Fleet Logistics Engine',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-indigo-600 dark:text-indigo-400',
      updates: [
        {
          title: 'Core Architecture & Fleet Scalability',
          desc: 'Major platform upgrade supporting expansive equipment libraries, multi-tier organizational hierarchies, and high-velocity fleet logistics.',
          badge: 'Major Release'
        },
        {
          title: 'Intelligent Battery & Power Asset Management',
          desc: 'Comprehensive battery health tracking, cycle telemetry, and maintenance forecasting for high-draw production power systems.',
          badge: 'Power Telemetry'
        }
      ]
    },
    {
      version: 'v5.21.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Smart Intent-Driven User Onboarder & Dynamic Use-Case Auto-Configuration Engine',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-[#ff4f3a]',
      updates: [
        {
          title: 'Interactive Multi-Step Intent Onboarder',
          desc: 'Added a 5-step smart onboarding wizard on initial sign-in and on-demand recalibration. Asks users for their exact intentions (Kit Building, Gear Asset Registry, Multi-Warehouse Inventory, Asset Labeling & Barcodes, Field Kiosk Checkouts, Safety Inspections, B2B Rentals).',
          badge: 'Smart Onboarding'
        },
        {
          title: 'Dynamic AI Module Layout Auto-Configuration',
          desc: 'Intelligent AI recommendation engine maps selected intents to ideal platform modules, giving users a single click to auto-configure their workspace layout and hide unneeded navigation clutter.',
          badge: 'Auto-Config Engine'
        },
        {
          title: 'On-Demand Workspace Recalibration',
          desc: 'Integrated one-click workspace setup recalibration across the Quick Actions Drawer, Profile Settings, and Command Palette.',
          badge: 'Workspace Calibration'
        }
      ]
    },
    {
      version: 'v5.20.1',
      tag: 'Stable',
      tagBg: 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20 dark:bg-emerald-500/20 dark:text-emerald-300',
      title: 'Security Audit & Hardening: Developer Endpoints, SSRF Mitigation, Cryptographic Webhooks & Brand Standardization',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Developer Endpoints Security Audit',
          desc: 'Hardened /api/developer/* endpoints with crypto.timingSafeEqual for timing-attack-proof API key authentication, and enforced strict HTML input escaping for embed configurations.',
          badge: 'Security Audit'
        },
        {
          title: 'SSRF Defense & URL Allow-Listing on /api/url-to-base64',
          desc: 'Refactored /api/url-to-base64 to enforce strict server-side authentication gating (req.user.uid check), explicit CDN domain & image extension allow-listing, zero redirects (maxRedirects: 0), Content-Type MIME validation, and blocking of internal IP/metadata ranges.',
          badge: 'SSRF Hardening'
        },
        {
          title: 'Cryptographic Webhook Signature Validation',
          desc: 'Enforced timing-safe HMAC SHA-256 signature check verification across Dodo Payments and Paddle webhook handlers (/api/webhooks/dodopayments & /api/webhooks/paddle) with fail-closed security.',
          badge: 'Webhook Token Validation'
        },
        {
          title: 'Brand Standardization to Packer.Tools',
          desc: 'Standardized all user-visible brand references to "Packer.Tools" across UI headers, modals, email dispatches, and marketing assets to match the canonical brand logo.',
          badge: 'Branding'
        }
      ]
    },
    {
      version: 'v5.20.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Full Packing List Control Center & Multi-List Management Suite',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'List Settings & Configuration Suite',
          desc: 'Built out the full List Settings & Actions control panel with visibility toggles (public/private with shareable links), custom list labels/tags, archive/unarchive controls, and list deletion.',
          badge: 'List Control'
        },
        {
          title: 'Kit Conversion & Container Linking',
          desc: 'Convert any packing list directly into a reusable Master Kit container with nested add-ons, or link/unlink existing flight cases and pelicans.',
          badge: 'Kits & Hardware'
        },
        {
          title: 'Cross-List Merge & Item Import/Export',
          desc: 'Import all items from another list into current list or append current list items into target lists with automatic sequence ordering.',
          badge: 'Operations'
        },
        {
          title: 'Marketplace Publishing & Print Exports',
          desc: 'Set pricing, currency, and pitches to publish lists on the public Marketplace, or generate ATA Carnet customs declarations and CSV sheets.',
          badge: 'Marketplace & Print'
        }
      ]
    },
    {
      version: 'v5.19.4',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Universal Accidental Deletion Confirmation Dialogs & Protection',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Universal Confirm Delete Modal Component',
          desc: 'Introduced an animated confirmation dialog with target item highlights, batch count badges, loading feedback, and Escape key dismissal.',
          badge: 'UX / Protection'
        },
        {
          title: 'Packing List & Container Safeguards',
          desc: 'Replaced browser confirm prompts with rich deletion dialogs across item deletions, bulk selections, container removals, and list purges.',
          badge: 'List Management'
        },
        {
          title: 'Inventory & Rack Unit Protection',
          desc: 'Added confirmation modal integrations for inventory asset rows and rack unit layouts to prevent accidental asset loss.',
          badge: 'Assets & Racks'
        }
      ]
    },
    {
      version: 'v5.19.3',
      tag: 'Stable',
      tagBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300',
      title: 'Inline Project Creation & Mobile List Modal Optimization',
      date: 'August 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Inline Project Creation in List Setup Window',
          desc: 'Provision new project workspaces directly inside the "Create New List" modal with automatic list linking.',
          badge: 'Feature / Workflow'
        },
        {
          title: 'Mobile Modal UI & Viewport Auto-Zoom Fixes',
          desc: 'Enhanced list setup modal layout with custom dropdown arrows, touch-friendly targets, and iOS WebKit viewport zoom prevention.',
          badge: 'UI / Mobile'
        }
      ]
    },
    {
      version: 'v5.19.2',
      tag: 'Stable',
      tagBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300',
      title: 'Mobile UI Alignment & Selection Toolbar Centering Fix',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Mobile Selection Toolbar Centering',
          desc: 'Fixed CSS transform conflicts that caused bottom selection toolbars to displace off-center on mobile viewports.',
          badge: 'UI / Mobile'
        },
        {
          title: 'Responsive Padding & Safe Viewport Offsets',
          desc: 'Optimized floating action bars across Gear Library and Inventory Sheets with left-3 right-3 mobile boundaries and bottom-22 spacing above tab bars.',
          badge: 'UX / Responsive'
        }
      ]
    },
    {
      version: 'v5.19.1',
      tag: 'Patch',
      tagBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300',
      title: 'Security Hardening: SSRF Defense, Fail-Closed Webhooks & Developer Endpoint Auth',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'SSRF Protection for /api/url-to-base64 & Image Scrapers',
          desc: 'Added dedicated SSRF validation engine blocking internal subnets, loopbacks, and non-HTTP protocols on /api/url-to-base64, /api/analyze-item, and /api/extract-case-url endpoints.',
          badge: 'Security'
        },
        {
          title: 'Protected /api/developer/* Endpoints',
          desc: 'Enforced mandatory API key header authentication (requireDevApiKey) on /api/developer/lists and /api/developer/gear, and session token auth on /api/developer/embed.',
          badge: 'Authentication'
        },
        {
          title: 'Fail-Closed Webhook Secret Enforcement',
          desc: 'Updated Paddle and Dodo payment webhooks (/api/webhooks/paddle, /api/webhooks/dodopayments) to fail-closed behavior, rejecting unsigned requests when secrets or signatures are missing.',
          badge: 'Payment Security'
        },
        {
          title: 'Authenticated Label Studio Operations',
          desc: 'Enforced user authentication middleware on label printing, template creation, template deletion, and marketplace publishing routes.',
          badge: 'Hardening'
        }
      ]
    },
    {
      version: 'v5.19.0',
      tag: 'Stable',
      tagBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300',
      title: 'Landing Page Redesign, Single Header Login & Soft Dark Glassmorphism',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Single Unified Header & Login Flow',
          desc: 'Eliminated redundant double-login buttons and top bar clutter on the landing page into a clean floating glass navigation bar.',
          badge: 'UI Perfection'
        },
        {
          title: 'Soft Rounded Dark Glassmorphism',
          desc: 'Replaced sharp dark container edges with modern rounded border contours (rounded-2xl / rounded-3xl) and subtle neon accents.',
          badge: 'Aesthetics'
        },
        {
          title: 'Integrated Regional Community & Currency Controls',
          desc: 'Embedded multi-tenant community portal selection and currency toggles directly inside the top navigation header.',
          badge: 'Global Portal'
        }
      ]
    },
    {
      version: 'v5.18.6',
      tag: 'Stable',
      tagBg: 'bg-blue-500/10 text-blue-600 border-blue-500/20 dark:bg-blue-500/20 dark:text-blue-300',
      title: 'Dynamic Module Import Recovery, Cache Invalidation & CTA/Footer Alignment',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Dynamic Module Import Auto-Recovery',
          desc: 'Implemented exponential backoff retry and automatic Service Worker cache invalidation on chunk load failures in route imports to eliminate white-screen crashes during server updates.',
          badge: 'Core Stability'
        },
        {
          title: 'Enhanced Error Boundary Recovery',
          desc: 'Added smart import error detection and a dedicated "Reload & Clear Cache" action to ErrorBoundary that forcefully purges stale PWA service workers and refreshes the browser module graph.',
          badge: 'UX Safeguard'
        },
        {
          title: 'Standardized Free Trial & Demo CTAs',
          desc: 'Unified call-to-actions across landing pages, pricing grids, paywalls, and profile gates to "Start Free Trial — 14 Days →" and "Book a Demo".',
          badge: 'CTA Alignment'
        },
        {
          title: 'Context-Aware Footer Bylines',
          desc: 'Implemented split footer bylines for formal/public contexts ("Built by Digital Bure · Fiji · For crews worldwide") and in-app views ("Made in 🇫🇯 with 💙 | App by Digital Bure").',
          badge: 'Footer Update'
        }
      ]
    },
    {
      version: 'v5.18.5',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Marketing Copy Alignment, CTA Standardization & Split Footer Byline',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Standardized Call-to-Actions',
          desc: 'Unified all free trial and demo CTAs across landing pages, pricing grids, paywalls, and profile gates to "Start Free Trial — 14 Days →" and "Book a Demo".',
          badge: 'Copy Alignment'
        },
        {
          title: 'Context-Aware Footer Bylines',
          desc: 'Implemented split footer bylines for formal/public contexts ("Built by Digital Bure · Fiji · For crews worldwide") and in-app/casual views ("Made in 🇫🇯 with 💙 | App by Digital Bure").',
          badge: 'Footer Update'
        },
        {
          title: 'MCP Marketing Kit & Positioning Synchronization',
          desc: 'Updated get_marketing_messaging_kit and packer://marketing-playbook MCP tools with tagline "Production Logistics OS for Professional Crews" and canonical positioning "signed, bidirectional manifest".',
          badge: 'MCP Update'
        }
      ]
    },
    {
      version: 'v5.18.4',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'MCP Security Hardening, Multi-Tenant Isolation & Claude OAuth 2.0 Integration',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Claude Custom Connector OAuth 2.0',
          desc: 'Implemented full OAuth 2.0 authorization code & token endpoints with discovery metadata at /.well-known/oauth-authorization-server for seamless integration with Claude AI.',
          badge: 'OAuth 2.0 Auth'
        },
        {
          title: 'Fail-Closed Parameter Validation',
          desc: 'Eliminated unauthenticated fallback defaults across MCP gear and inventory write tools. Strict explicit user UID validation is now enforced.',
          badge: 'Security Patch'
        },
        {
          title: 'Elevated Admin Tool Authorization',
          desc: 'Secured cross-tenant administrative discovery and telemetry tools (list_organizations, lookup_user, update_user_plan) with adminApiKey access checks.',
          badge: 'Multi-Tenant Security'
        }
      ]
    },
    {
      version: 'v5.18.3',
      tag: 'Stable',
      tagBg: 'bg-neutral-500/10 text-neutral-600 border-neutral-500/20 dark:bg-neutral-500/20 dark:text-neutral-300',
      title: 'Production Cloud Run Custom Domain MCP Connector (https://packer.tools/api/mcp/sse)',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Production Custom Domain Endpoint',
          desc: 'Updated all Model Context Protocol (MCP) server integration targets and documentation to https://packer.tools/api/mcp/sse.',
          badge: 'Cloud Run Production'
        },
        {
          title: 'Admin Documentation Sync',
          desc: 'Synchronized terminal command snippets and JSON config blocks across the platform documentation for immediate pairing.',
          badge: 'Documentation'
        },
        {
          title: 'Server Version Sync',
          desc: 'Updated backend MCP JSON-RPC server info to v5.18.3.',
          badge: 'Backend RPC'
        }
      ]
    },
    {
      version: 'v5.18.2',
      tag: 'Stable',
      tagBg: 'bg-purple-500/10 text-purple-600 border-purple-500/20 dark:bg-purple-500/20 dark:text-purple-300',
      title: 'MCP SSE Keep-Alive Heartbeats, CORS Headers & Stateless HTTP Fallback',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'Cross-Origin CORS Header Enablement',
          desc: 'Enabled full wildcard CORS headers and options preflight handling across all /api/mcp endpoints for external AI connectors.',
          badge: 'CORS Security'
        },
        {
          title: 'SSE Stream Keep-Alive Ping Engine',
          desc: 'Added 15-second SSE heartbeat pings to prevent proxy and Cloud Run network timeouts during active AI agent sessions.',
          badge: 'Reliability'
        },
        {
          title: 'Stateless HTTP JSON-RPC Endpoint',
          desc: 'Added direct REST-style POST RPC handling on /api/mcp and /api/mcp/sse for non-SSE MCP clients.',
          badge: 'MCP Protocol'
        }
      ]
    },
    {
      version: 'v5.18.1',
      tag: 'Stable',
      tagBg: 'bg-purple-500/10 text-purple-600 border-purple-500/20 dark:bg-purple-500/20 dark:text-purple-300',
      title: 'React Duplicate Key Resolution & Lockfile Synchronization',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-emerald-600 dark:text-emerald-400',
      updates: [
        {
          title: 'React Non-Unique Key Resolution',
          desc: 'Fixed duplicate key warning issues in GearLibrary category groups, AdminPanel brand tags, and WhatsNewModal tabs by assigning composite index keys.',
          badge: 'Bug Fix'
        },
        {
          title: 'Package Lockfile Synchronization',
          desc: 'Synchronized package.json and lockfile dependencies cleanly across build environments.',
          badge: 'Build'
        },
        {
          title: 'MCP Server & Knowledge Base Sync',
          desc: 'Updated backend MCP server tool descriptions and Knowledge Base guide resources to v5.18.1 standards.',
          badge: 'MCP Sync'
        }
      ]
    },
    {
      version: 'v5.18.0',
      tag: 'Stable',
      tagBg: 'bg-purple-500/10 text-purple-600 border-purple-500/20 dark:bg-purple-500/20 dark:text-purple-300',
      title: 'Claude Code, Claude Marketing Agent & Cursor MCP Server Integration',
      date: 'July 2026',
      icon: Cpu,
      color: 'text-purple-600 dark:text-purple-400',
      updates: [
        {
          title: 'Native Model Context Protocol (MCP) Server',
          desc: 'Exposes a full-duplex SSE transport endpoint (/api/mcp/sse) for Claude Code CLI, Claude Desktop, and Cursor.',
          badge: 'MCP Server'
        },
        {
          title: 'Claude Marketing Agent Positioning Kit',
          desc: 'get_marketing_messaging_kit tool & packer://marketing-playbook resource providing campaign angles for 6 key industries.',
          badge: 'Marketing AI'
        },
        {
          title: 'Live App Capability & Documentation Sync',
          desc: 'get_app_capabilities, get_release_notes, and get_knowledge_base_guide keep Claude synced on platform specs and v5.18.0 features.',
          badge: 'Docs Sync'
        },
        {
          title: 'Admin User & Telemetry Management',
          desc: 'Remote tools to lookup user profiles, update subscription plan tiers, and read system health metrics.',
          badge: 'Admin'
        }
      ]
    },
    {
      version: 'v5.17.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-100 text-neutral-600 border-neutral-200 dark:bg-neutral-800 dark:text-neutral-400',
      title: 'Multi-Select Group & Ungroup Shapes Engine in Organizer Designer',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Multi-Select & Group/Ungroup Shapes Engine',
          desc: 'Select multiple shapes with Shift/Ctrl/Cmd click and group them with Ctrl+G or ungroup with Ctrl+Shift+G.',
          badge: 'Canvas CAD'
        },
        {
          title: 'Interactive Group Bounding Overlay',
          desc: 'Renders dynamic purple dashed bounding overlays with Lock Group and Ungroup quick-action controls.',
          badge: 'UI Controls'
        },
        {
          title: 'Synchronized Group Drag & Scaling',
          desc: 'Move or resize entire grouped shape collections simultaneously with automatic relative coordinate scaling.',
          badge: 'Interactivity'
        }
      ]
    },
    {
      version: 'v5.16.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-100 text-neutral-600 border-neutral-200',
      title: 'Organizer Designer SVG/PNG CAD Export & Magnetic Snap Alignment Engine',
      date: 'July 2026',
      icon: Layers,
      color: 'text-primary',
      updates: [
        {
          title: 'Vector & High-Res PNG CAD Export',
          desc: 'Export foam layout sketches instantly to vector SVG or 1600x1067 high-resolution PNG image files.',
          badge: 'CAD Export'
        },
        {
          title: 'Magnetic Snap Alignment Engine',
          desc: 'Smart magnetic edge-to-edge, center-axis, and container boundary snapping with active cyan guide lines.',
          badge: 'Alignment'
        },
        {
          title: 'Magnetic Controls & Persistence',
          desc: 'Enable/disable magnetic snapping via toolbar toggle and save settings into Firestore container sketches.',
          badge: 'Persistence'
        }
      ]
    },
    {
      version: 'v5.15.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-100 text-neutral-600 border-neutral-200',
      title: 'Public Share Links Resolution, Non-Auth Public Asset Access & Security Rules Hardening',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Unauthenticated Item & Public Bio Access',
          desc: 'Shared gear items, public digital passports, and public packing lists can now be accessed directly without requiring user authentication.',
          badge: 'Public Sharing'
        },
        {
          title: 'Collection Group Firestore Fallback',
          desc: 'Shared item resolution automatically queries collectionGroup when owner ID params are omitted in direct links or QR scans.',
          badge: 'Smart Lookup'
        },
        {
          title: 'Firestore Security Rules Hardening',
          desc: 'Updated security rules to allow read permissions for public gear items, booking conditions, and shared packing lists while maintaining full mutation protections.',
          badge: 'Security'
        }
      ]
    },
    {
      version: 'v5.14.0',
      tag: 'Stable',
      tagBg: 'bg-neutral-100 text-neutral-600 border-neutral-200',
      title: 'Native Mobile UX Redesign, iOS Sheet Drag Handles & Tactile Haptic Feedback',
      date: 'July 2026',
      icon: Smartphone,
      color: 'text-primary',
      updates: [
        {
          title: 'Native Mobile Navigation Bar',
          desc: 'Redesigned mobile navigation bar with active tab spring indicators, dark mode backdrop blurs, and enlarged touch targets.',
          badge: 'Mobile UX'
        },
        {
          title: 'iOS Pull Handle Bottom Sheets',
          desc: 'Quick Create and direct workflow menus now featuring native iOS-style pull handle indicators and smooth gesture dismissals.',
          badge: 'Native Feel'
        },
        {
          title: 'System-Wide Tactile Haptics',
          desc: 'Integrated tactile vibration feedback across navigation tabs, search buttons, drawer toggles, and action sheets for physical touch confirmation.',
          badge: 'Haptics'
        }
      ]
    },
    {
      version: 'v5.13.0',
      tag: 'Previous',
      tagBg: 'bg-neutral-100 text-neutral-700 border-neutral-200',
      title: 'Onboarded Kit Scenario Coaching, Extended Travel Cases & 2D Spatial Blueprints',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Onboarded Kit Scenario Coaching',
          desc: 'Dukey AI Assistant now analyzes your actual onboarded equipment items to explain customized operational scenarios (Film production, AV rack builds, Outdoor expeditions, Field clinics).',
          badge: 'Dukey AI'
        },
        {
          title: 'Extended Travel Cases & Backpacks',
          desc: 'Expanded Travel Case spec sheet extractor supporting hard cases, camera backpacks (Peak Design, Lowepro), ready-built 19" rack enclosures (Gator, SKB), and soft padded bags.',
          badge: 'Travel Cases'
        },
        {
          title: '2D Spatial Case Blueprints',
          desc: 'Interactive 2D spatial arrangement visualizer for modeling gear fit inside case interior dimensions before physical loading.',
          badge: '2D Blueprint'
        },
        {
          title: 'Resilient 429 Heuristic Fallbacks',
          desc: 'Quota-resilient heuristic engines across all AI endpoints serving intelligent offline responses with developer console warning notices.',
          badge: 'AI Core'
        }
      ]
    },
    {
      version: 'v5.12.0',
      tag: 'Previous',
      tagBg: 'bg-neutral-100 text-neutral-700 border-neutral-200',
      title: 'Plain Paper Presets, Temporary Barcode Cut Guides & Perfect Isolation Prints',
      date: 'July 2026',
      icon: QrCode,
      color: 'text-primary',
      updates: [
        {
          title: 'Plain Paper Presets & Templates',
          desc: 'Introduced 4 new print templates designed for printing on standard non-adhesive papers (A4 & Letter size). Users can now select 8-card grid structures or single giant temporary labels to conserve paper.',
          badge: 'Plain Paper Presets'
        },
        {
          title: '✂️ Print Cut Guides',
          desc: 'Plain paper templates automatically render dynamic dashed border cut guides and scissor-friendly indicators to make slicing out temporary labels quick and precise.',
          badge: 'Label Cut Guides'
        },
        {
          title: 'Perfect Print Isolation',
          desc: 'Refactored CSS print rules to guarantee standard background and portal isolation, preventing multi-page overflows, double print triggers, and margin shifting.',
          badge: 'Print Engine'
        }
      ]
    },
    {
      version: 'v5.11.0',
      tag: 'Previous',
      tagBg: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      title: 'Mobile Touch Target Standards & High-Density UX Optimization',
      date: 'July 2026',
      icon: Smartphone,
      color: 'text-orange-500',
      updates: [
        {
          title: '48x48px Touch Target Standard',
          desc: 'Upgraded all mobile navigation, action buttons, bulk selection checkboxes, and tab triggers to meet the minimum 48x48px touch target standard to eliminate accidental taps.',
          badge: 'Mobile Touch Target'
        },
        {
          title: 'High-Density Inventory Lists',
          desc: 'Enhanced spatial layout and item row touch areas across Gear Library, Custom Inventory sheets, and Packing Manifests for smooth field operations on mobile displays.',
          badge: 'List UX'
        },
        {
          title: 'Field Operation Performance',
          desc: 'Optimized touch-manipulation CSS rules and mobile modal layouts for date pickers and photo pickers across touch-enabled devices.',
          badge: 'Performance'
        }
      ]
    },
    {
      version: 'v5.10.0',
      tag: 'Previous',
      tagBg: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      title: 'Haptics & Public Read-Only Sharing Links',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-orange-500',
      updates: [
        {
          title: 'Haptic Micro-interactions',
          desc: 'Integrated window.navigator.vibrate haptic triggers into primary on-set interactions like QR scanning and packing additions for high-fidelity physical feedback.',
          badge: 'Haptic Feedback'
        },
        {
          title: 'Public Read-Only Sharing',
          desc: 'Generate secure, unique public sharing links for individual assets or inventory items allowing non-authenticated guests to view bio, coordinates, and contact details.',
          badge: 'Public Sharing'
        },
        {
          title: 'Logo Branding Export',
          desc: 'Fully customizable company logo uploads and custom primary hex colors automatically populated on generated packing manifest PDFs.',
          badge: 'Branding PDF'
        }
      ]
    },
    {
      version: 'v5.9.0',
      tag: 'Previous',
      tagBg: 'bg-emerald-50 text-emerald-700 border-emerald-100',
      title: 'Batch PDF Packing Manifest & Label Studio',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Batch Processing Utility',
          desc: 'Select multiple items from your custom inventories to simultaneously trigger custom actions, bulk replication, or printing.',
          badge: 'Batch Utility'
        },
        {
          title: 'Label Studio Integration',
          desc: 'Send multi-selected items instantly to Label Studio for professional batch barcode customization, margins, and layouts.',
          badge: 'Label Studio'
        },
        {
          title: 'Secure PDF Packing Manifest',
          desc: 'Format selected records into elegant cargo sheets with logistics indicators, load dates, custom weights, and sign-off custody locks.',
          badge: 'Cargo Manifest'
        }
      ]
    },
    {
      version: 'v5.8.0',
      tag: 'Avery Layouts',
      tagBg: 'bg-indigo-50 text-indigo-700 border-indigo-100',
      title: 'Physical Avery Sheets Mode & Storage Safeguards',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Avery Label Sheet Designer',
          desc: 'Toggle between standard ribbons and physical multi-column label sheets (Avery 5160, 5161, 5162, etc.). Custom-tailor margins, row layouts, and spacing presets effortlessly.',
          badge: 'Avery Printing'
        },
        {
          title: 'Start Slot Selector',
          desc: 'Select a custom starting label slot when printing partially-used Avery sheets to prevent unnecessary material waste.',
          badge: 'Start Slot'
        },
        {
          title: 'Storage Exhaustion Monkey-Patch',
          desc: 'Engineered automatic interceptors for localStorage and sessionStorage, auto-purging obsolete cache entries on private-browsing QuotaExceeded errors.',
          badge: 'Crash Protection'
        }
      ]
    },
    {
      version: 'v5.7.0',
      tag: 'Bulk Operations',
      tagBg: 'bg-indigo-50 text-indigo-700 border-indigo-100',
      title: 'Bulk List Copying & Multi-Select Operations',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: 'Cross-List Bulk Copying',
          desc: 'Allows users to replicate selected gear library items completely into custom inventory sheets or packing lists, complete with automatic item instantiation.',
          badge: 'List Copy'
        },
        {
          title: 'Fast Status Updates',
          desc: 'Instantly transitions selected assets across Available, In Use, Maintenance, Retired, or Missing states, utilizing chunked Firestore batches.',
          badge: 'Bulk Status'
        },
        {
          title: 'Real-time List Sync',
          desc: 'Configured deep-listening subscriptions for active packing lists, enabling on-the-fly list creations and exports in the multi-select terminal.',
          badge: 'List Sync'
        }
      ]
    },
    {
      version: 'v5.6.0',
      tag: 'Stability Upgrade',
      tagBg: 'bg-neutral-50 text-neutral-600 border-neutral-200/50',
      title: 'Mobile Direct Load & Loading Safeguards',
      date: 'July 2026',
      icon: Sparkles,
      color: 'text-rose-500',
      updates: [
        {
          title: 'Direct Item Loading',
          desc: 'Allows items to be loaded directly to new or existing lists/inventories from the mobile central Add menu without requiring prior library registration.',
          badge: 'Direct Load'
        },
        {
          title: 'Multi-Way Cross Synchronization',
          desc: 'Choose to automatically register directly loaded items to the Central Gear Library, or replicate them across both packing lists and custom sheet inventories.',
          badge: 'Flexible Sync'
        },
        {
          title: 'Loading Skeleton Safety Fallbacks',
          desc: 'Added 2.5-second automated fallbacks to real-time sync connections, ensuring the app gracefully bypasses slow database snapshots and never remains stuck.',
          badge: 'Timeout Safeguards'
        }
      ]
    },
    {
      version: 'v5.5.0',
      tag: 'Offline Sync',
      tagBg: 'bg-indigo-50 text-indigo-700 border-indigo-100',
      title: 'Service Worker IndexedDB Caching',
      date: 'July 2026',
      icon: CloudOff,
      color: 'text-emerald-500',
      updates: [
        {
          title: 'Resilient SW Caching',
          desc: 'Primary gear library list and custom inventories are cached locally inside the Service Worker\'s IndexedDB, avoiding blank screens.',
          badge: 'IndexedDB'
        },
        {
          title: 'Automated Offline Failover',
          desc: 'The app seamlessly detects project read-quota exceptions or internet outages and instantly feeds records from the local database.',
          badge: 'Auto-Failover'
        }
      ]
    },
    {
      version: 'v5.4.0',
      tag: 'UI Refresh',
      tagBg: 'bg-indigo-50 text-indigo-700 border-indigo-100',
      title: 'Fluid Mobile Experiences',
      date: 'May 2026',
      icon: Smartphone,
      color: 'text-indigo-500',
      updates: [
        {
          title: 'Spring Bottom Tab Bar',
          desc: 'A gorgeous, ergonomic mobile navigation bar featuring custom micro-animations, quick-action center, and responsive sub-menu drawers.',
          badge: 'Spring Physics'
        },
        {
          title: 'Lazy Page Performance',
          desc: 'Core dashboard assets are split-chunked to load on demand, reducing start-up package size by up to 45%.',
          badge: 'Performance'
        }
      ]
    },
    {
      version: 'v5.3.0',
      tag: 'Major Engine Upgrade',
      tagBg: 'bg-primary/5 text-primary border-primary/10',
      title: 'Enterprise Auditing & Batch Security',
      date: 'March 2026',
      icon: Sparkles,
      color: 'text-primary',
      updates: [
        {
          title: '500-Item Bulk Partitioning',
          desc: 'Safeguarded all bulk allocations and inventory assignments with loop-based partition chunking, strictly honoring Firestore\'s 500 write-batch limit.',
          badge: 'Batch Safe'
        },
        {
          title: 'Cost-Slasher Analytics Queries',
          desc: 'Switched from client-side array pulling to serverless metadata aggregations via getCountFromServer, cutting project storage read billing.',
          badge: 'Serverless'
        },
        {
          title: 'Interactive QR Label Printers',
          desc: 'Added bulk barcode layout selector print sheets, featuring responsive grid sizing and custom asset code layout presets.',
          badge: 'QR Printer'
        },
        {
          title: 'Signature Kiosk Terminals',
          desc: 'Introduced the standalone Kiosk Mode featuring digital signature canvas captures for verified gear handovers.',
          badge: 'Secure Checkout'
        }
      ]
    }
  ];

  const filteredReleases = activeTab === 'all' 
    ? releases 
    : releases.filter(r => r.version === `v${activeTab}`);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex flex-col items-center justify-center p-3 sm:p-4 overflow-y-auto">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-neutral-950/50 backdrop-blur-md cursor-pointer"
          />

          {/* Modal Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: 'spring', damping: 25, stiffness: 350 }}
            className="relative bg-white border border-neutral-100 shadow-2xl rounded-2xl sm:rounded-[2.5rem] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden z-10 font-sans my-auto shrink-0"
          >
            {/* Header */}
            <div className="p-4 sm:p-6 border-b border-neutral-100 flex items-center justify-between gap-3 bg-white sticky top-0 z-20 shrink-0">
              <div className="space-y-1 min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="p-1.5 bg-primary/10 text-primary rounded-xl shrink-0">
                    <Sparkles size={16} className="animate-pulse" />
                  </span>
                  <span className="text-[10px] uppercase font-black tracking-widest text-neutral-400 truncate">Changelog Hub</span>
                </div>
                <h3 className="text-lg sm:text-2xl font-black text-neutral-950 uppercase tracking-tight">
                  What's New in Packer.Tools
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 bg-neutral-100 hover:bg-neutral-200 text-neutral-700 hover:text-black rounded-full transition shrink-0 active:scale-90 flex items-center justify-center cursor-pointer shadow-xs"
                title="Close Changelog"
                aria-label="Close Changelog"
              >
                <X size={20} className="stroke-[2.5]" />
              </button>
            </div>

            {/* Quick Filter Tabs */}
            <div className="px-4 sm:px-6 py-2.5 bg-neutral-50 border-b border-neutral-100 flex gap-2 overflow-x-auto scrollbar-none">
              <button
                onClick={() => setActiveTab('all')}
                className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border transition whitespace-nowrap ${
                  activeTab === 'all'
                    ? 'bg-neutral-950 border-neutral-950 text-white shadow-sm'
                    : 'bg-white border-neutral-200/60 text-neutral-500 hover:bg-neutral-100'
                }`}
              >
                All Releases
              </button>
              {releases.map((r, rIdx) => (
                <button
                  key={`rel-tab-${r.version}-${rIdx}`}
                  onClick={() => setActiveTab(r.version.replace('v', '') as any)}
                  className={`shrink-0 px-4 py-1.5 rounded-full text-xs font-black uppercase tracking-wider border transition whitespace-nowrap ${
                    activeTab === r.version.replace('v', '')
                      ? 'bg-neutral-950 border-neutral-950 text-white shadow-sm'
                      : 'bg-white border-neutral-200/60 text-neutral-500 hover:bg-neutral-100'
                  }`}
                >
                  {r.version} {r.version === 'v5.3.0' && '⭐'}
                </button>
              ))}
            </div>

            {/* Content Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 sm:space-y-8 min-h-0">
              {filteredReleases.map((release, relIdx) => {
                const IconComponent = release.icon;
                return (
                  <div key={`rel-card-${release.version}-${relIdx}`} className="space-y-3.5">
                    {/* Version Banner Title */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-neutral-100 pb-3">
                      <div className="flex items-start sm:items-center gap-2.5 min-w-0 flex-1">
                        <span className={`p-2 rounded-2xl bg-neutral-50 shrink-0 ${release.color}`}>
                          <IconComponent size={18} className="stroke-[2.5]" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <span className="font-extrabold text-neutral-950 text-base sm:text-lg tracking-tight block break-words">
                            {release.version}: {release.title}
                          </span>
                          <p className="text-[10px] text-neutral-400 font-bold uppercase tracking-wider mt-0.5">
                            Released {release.date}
                          </p>
                        </div>
                      </div>
                      <span className={`self-start sm:self-auto shrink-0 px-2.5 py-1 text-[10px] font-black uppercase tracking-wider rounded-xl border whitespace-nowrap ${release.tagBg}`}>
                        {release.tag}
                      </span>
                    </div>

                    {/* Feature Cards Grid */}
                    <div className="grid grid-cols-1 gap-3">
                      {release.updates.map((update, uIdx) => (
                        <div 
                          key={`update-${release.version}-${uIdx}`} 
                          className="p-3.5 sm:p-5 bg-neutral-50 border border-neutral-100 rounded-2xl sm:rounded-3xl space-y-1.5 group hover:bg-white hover:border-neutral-200/80 transition-all duration-200"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <h4 className="font-extrabold text-neutral-900 text-xs sm:text-sm flex items-start gap-1.5 min-w-0 flex-1 leading-snug">
                              <span className="text-primary shrink-0 mt-0.5">•</span>
                              <span className="break-words">{update.title}</span>
                            </h4>
                            <span className="shrink-0 text-[9px] font-black uppercase tracking-wider bg-white border border-neutral-200/60 px-2 py-0.5 rounded-md text-neutral-500 transition-colors whitespace-nowrap">
                              {update.badge}
                            </span>
                          </div>
                          <p className="text-xs text-neutral-500 font-medium leading-relaxed pl-3.5 sm:pl-4">
                            {update.desc}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer Information */}
            <div className="p-4 sm:p-5 bg-neutral-50 border-t border-neutral-100 flex items-center justify-between gap-4 text-xs font-semibold text-neutral-400 shrink-0">
              <div className="flex items-center gap-1.5 font-mono text-[10px] uppercase font-black min-w-0">
                <Terminal size={14} className="text-neutral-400 shrink-0" />
                <span className="truncate">PACKER ENGINE CORE STABLE</span>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <span className="text-[10px] uppercase font-black tracking-wide hidden sm:inline text-neutral-400">
                  Build v{APP_VERSION}
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 bg-neutral-950 hover:bg-black text-white text-xs font-black uppercase tracking-wider rounded-xl transition shadow-md hover:shadow-lg active:scale-95 cursor-pointer shrink-0"
                >
                  Got It
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
