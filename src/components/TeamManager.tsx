import React, { useState } from 'react';
import { Building2, Plus, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import type {
  BoutiqueConfig,
  BoutiqueMember,
  ShopType,
  SiteRole,
} from '../types';
import { SHOP_TYPE_LIST } from '../data/seedData';
import { sanitizeSlug } from '../utils/cms';

interface TeamManagerProps {
  activeSiteId: string;
  activeBoutique: BoutiqueConfig;
  accessibleBoutiques: BoutiqueConfig[];
  members: BoutiqueMember[];
  currentUserRole: SiteRole;
  onSwitchSite: (siteId: string) => void;
  onCreateStore: (payload: {
    siteId: string;
    name: string;
    tagline: string;
    city: string;
    shopType: ShopType;
    includeDemoCatalog: boolean;
  }) => Promise<void>;
  onInviteMember: (payload: {
    email: string;
    role: Exclude<SiteRole, 'admin'>;
    displayName: string;
  }) => Promise<void>;
  onUpdateMemberRole: (
    memberId: string,
    role: Exclude<SiteRole, 'admin'>,
  ) => Promise<void>;
  onRemoveMember: (memberId: string) => Promise<void>;
  onFeedback?: (msg: string) => void;
}

const ROLE_LABELS: Record<SiteRole, string> = {
  admin: 'Super Admin',
  owner: 'Propriétaire',
  manager: 'Responsable E-commerce & Stocks',
  editor: 'Éditeur CMS & Thèmes',
};

export function TeamManager({
  activeSiteId,
  activeBoutique,
  accessibleBoutiques,
  members,
  currentUserRole,
  onSwitchSite,
  onCreateStore,
  onInviteMember,
  onUpdateMemberRole,
  onRemoveMember,
  onFeedback,
}: TeamManagerProps) {
  const canManageTeam =
    currentUserRole === 'admin' || currentUserRole === 'owner';

  // New boutique modal state
  const [newSiteSlug, setNewSiteSlug] = useState('');
  const [newSiteName, setNewSiteName] = useState('');
  const [newSiteCity, setNewSiteCity] = useState('');
  const [newSiteTagline, setNewSiteTagline] = useState('');
  const [newSiteShopType, setNewSiteShopType] = useState<ShopType>('boucherie');
  const [includeDemo, setIncludeDemo] = useState(false);

  // Invite member form
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteRole, setInviteRole] =
    useState<Exclude<SiteRole, 'admin'>>('editor');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleCreateStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanId = sanitizeSlug(newSiteSlug || newSiteName, 48);
    if (cleanId.length < 2) {
      setErrorMsg('Indiquez un identifiant de boutique valide.');
      return;
    }
    setBusy(true);
    try {
      await onCreateStore({
        siteId: cleanId,
        name: newSiteName.trim(),
        tagline: newSiteTagline.trim(),
        city: newSiteCity.trim(),
        shopType: newSiteShopType,
        includeDemoCatalog: includeDemo,
      });
      setNewSiteSlug('');
      setNewSiteName('');
      setNewSiteCity('');
      setNewSiteTagline('');
      onFeedback?.(`Boutique « ${newSiteName} » créée (/s/${cleanId}).`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!inviteEmail.includes('@')) {
      setErrorMsg('Saisissez une adresse e-mail Google valide.');
      return;
    }
    setBusy(true);
    try {
      await onInviteMember({
        email: inviteEmail.trim().toLowerCase(),
        role: inviteRole,
        displayName: inviteName.trim(),
      });
      setInviteEmail('');
      setInviteName('');
      onFeedback?.(`Invitation envoyée à ${inviteEmail.trim().toLowerCase()}.`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invitation impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 min-w-0">
      {errorMsg && (
        <div className="p-3 bg-[#DC2626]/5 border border-[#DC2626]/20 rounded-lg text-xs text-[#DC2626] break-words">
          {errorMsg}
        </div>
      )}

      {/* Multi-Boutiques Workspace Switcher & Creation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-[#1B4332] shrink-0" />
            <h2 className="text-base font-semibold text-[#18181B]">
              Boutiques gérées ({accessibleBoutiques.length})
            </h2>
          </div>
          <p className="text-xs text-[#71717A] break-words">
            Chaque boutique dispose de son propre catalogue, ses stocks, ses pages, son thème, sa médiathèque et son équipe isolée.
          </p>

          <div className="space-y-2">
            {accessibleBoutiques.map((b) => {
              const isCurrent = b.id === activeSiteId;
              return (
                <div
                  key={b.id}
                  className={`p-3.5 rounded-xl border flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 min-w-0 ${
                    isCurrent
                      ? 'border-[#1B4332] bg-[#FAF9F6]'
                      : 'border-[#E6E4DE] bg-white'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-[#18181B] truncate">
                      {b.name}
                    </p>
                    <p className="text-[11px] font-mono text-[#71717A] truncate">
                      {b.id === 'main' ? '/ (principale)' : `/s/${b.id}`} · {b.city}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => onSwitchSite(b.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer shrink-0 ${
                      isCurrent
                        ? 'bg-[#1B4332] text-white'
                        : 'bg-[#FAF9F6] border border-[#E6E4DE] text-[#18181B] hover:bg-[#F1F0EC]'
                    }`}
                  >
                    {isCurrent ? 'Boutique active' : 'Ouvrir'}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-6 min-w-0 bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-4">
          <h3 className="text-sm font-semibold text-[#18181B] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#1B4332]" />
            Créer une nouvelle boutique indépendante
          </h3>
          <form onSubmit={(e) => void handleCreateStore(e)} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Nom de la boutique
                </label>
                <input
                  type="text"
                  required
                  value={newSiteName}
                  onChange={(e) => setNewSiteName(e.target.value)}
                  placeholder="Ex. Cave des Chartrons"
                  maxLength={80}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Identifiant URL (/s/...)
                </label>
                <input
                  type="text"
                  value={newSiteSlug}
                  onChange={(e) => setNewSiteSlug(e.target.value)}
                  placeholder={sanitizeSlug(newSiteName || 'ma-boutique', 48)}
                  maxLength={48}
                  className="w-full px-3 py-2 text-xs font-mono bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Ville / Quartier
                </label>
                <input
                  type="text"
                  required
                  value={newSiteCity}
                  onChange={(e) => setNewSiteCity(e.target.value)}
                  placeholder="Bordeaux · Chartrons"
                  maxLength={60}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#52525B]">
                  Secteur métier
                </label>
                <select
                  value={newSiteShopType}
                  onChange={(e) => setNewSiteShopType(e.target.value as ShopType)}
                  className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
                >
                  {SHOP_TYPE_LIST.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#52525B]">
                Description d’accroche
              </label>
              <input
                type="text"
                required
                value={newSiteTagline}
                onChange={(e) => setNewSiteTagline(e.target.value)}
                placeholder="Votre proposition de valeur..."
                maxLength={160}
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-[#18181B] cursor-pointer">
              <input
                type="checkbox"
                checked={includeDemo}
                onChange={(e) => setIncludeDemo(e.target.checked)}
              />
              Préremplir avec un catalogue de démonstration (sinon boutique vierge)
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Création en cours...' : 'Créer et ouvrir la boutique'}
            </button>
          </form>
        </div>
      </div>

      {/* RBAC Team Management for active boutique */}
      <div className="bg-white border border-[#E6E4DE] rounded-xl p-4 sm:p-6 space-y-5 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#18181B] flex items-center gap-2 break-words">
              <ShieldCheck className="w-4 h-4 text-[#1B4332] shrink-0" />
              <span className="break-words">Équipe & Permissions RBAC · {activeBoutique.name}</span>
            </h2>
            <p className="text-xs text-[#71717A]">
              Votre rôle actuel sur ce site :{' '}
              <span className="font-semibold text-[#18181B]">
                {ROLE_LABELS[currentUserRole]}
              </span>
            </p>
          </div>
        </div>

        {/* Role Capability Matrix */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
          <div className="p-3.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-1">
            <p className="font-semibold text-[#18181B]">Propriétaire (owner)</p>
            <p className="text-[#52525B]">
              Accès complet : équipe, modules, paramètres boutique, catalogue, commandes, analytics et pages.
            </p>
          </div>
          <div className="p-3.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-1">
            <p className="font-semibold text-[#18181B]">Responsable (manager)</p>
            <p className="text-[#52525B]">
              Gestion produits & variantes, stocks, validation des commandes, analytics et médiathèque.
            </p>
          </div>
          <div className="p-3.5 bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg space-y-1">
            <p className="font-semibold text-[#18181B]">Éditeur (editor)</p>
            <p className="text-[#52525B]">
              Éditeur visuel de pages, menus de navigation, SEO, thèmes visuels et médiathèque.
            </p>
          </div>
        </div>

        {canManageTeam && (
          <form
            onSubmit={(e) => void handleInvite(e)}
            className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-2 border-t border-[#E6E4DE]"
          >
            <div className="md:col-span-4 space-y-1">
              <label className="text-xs font-medium text-[#52525B]">
                E-mail Google du collaborateur
              </label>
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="collaborateur@exemple.com"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-medium text-[#52525B]">Nom affiché</label>
              <input
                type="text"
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="Prénom Nom"
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              />
            </div>
            <div className="md:col-span-3 space-y-1">
              <label className="text-xs font-medium text-[#52525B]">Rôle RBAC</label>
              <select
                value={inviteRole}
                onChange={(e) =>
                  setInviteRole(e.target.value as Exclude<SiteRole, 'admin'>)
                }
                className="w-full px-3 py-2 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded-lg"
              >
                <option value="editor">Éditeur CMS & Thèmes</option>
                <option value="manager">Responsable E-commerce</option>
                <option value="owner">Co-Propriétaire</option>
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold bg-[#1B4332] text-white rounded-lg hover:bg-[#143326] cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Inviter
              </button>
            </div>
          </form>
        )}

        {/* Members Table */}
        <div className="overflow-x-auto border border-[#E6E4DE] rounded-xl w-full min-w-0">
          <table className="w-full min-w-[540px] text-xs">
            <thead>
              <tr className="bg-[#FAF9F6] border-b border-[#E6E4DE] text-left text-[#71717A]">
                <th className="py-2.5 px-4 font-medium">Collaborateur</th>
                <th className="py-2.5 px-4 font-medium">Statut</th>
                <th className="py-2.5 px-4 font-medium">Rôle</th>
                {canManageTeam && <th className="py-2.5 px-4 font-medium text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E6E4DE]">
              {members.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-6 text-center text-[#71717A]">
                    Aucun collaborateur invité sur cette boutique.
                  </td>
                </tr>
              ) : (
                members.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4">
                      <p className="font-medium text-[#18181B]">
                        {m.displayName || m.email}
                      </p>
                      <p className="text-[11px] text-[#71717A]">{m.email}</p>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={
                          m.uid ? 'text-[#16A34A] font-medium' : 'text-[#D97706]'
                        }
                      >
                        {m.uid ? 'Actif' : 'En attente de connexion'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      {canManageTeam ? (
                        <select
                          value={m.role}
                          onChange={(e) =>
                            void onUpdateMemberRole(
                              m.id,
                              e.target.value as Exclude<SiteRole, 'admin'>,
                            )
                          }
                          className="px-2 py-1 text-xs bg-[#FAF9F6] border border-[#E6E4DE] rounded"
                        >
                          <option value="editor">Éditeur CMS</option>
                          <option value="manager">Responsable E-commerce</option>
                          <option value="owner">Propriétaire</option>
                        </select>
                      ) : (
                        <span>{ROLE_LABELS[m.role]}</span>
                      )}
                    </td>
                    {canManageTeam && (
                      <td className="py-2.5 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => void onRemoveMember(m.id)}
                          aria-label={`Retirer ${m.email}`}
                          className="p-1.5 text-[#71717A] hover:text-[#DC2626] rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
