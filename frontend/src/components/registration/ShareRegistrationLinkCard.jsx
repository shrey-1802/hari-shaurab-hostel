import React, { useState, useEffect } from 'react';
import { registrationService } from '../../services/registrationService';
import { useAuth } from '../../context/AuthContext';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { Badge } from '../ui/Badge';
import { Copy, Check, ExternalLink, Sparkles, Shield } from 'lucide-react';
import { formatRoomRangeLabel } from '../../utils/roomConfig';

export const ShareRegistrationLinkCard = () => {
  const { user, isMainLeader } = useAuth();
  const [linkData, setLinkData] = useState(null);
  const [copiedToken, setCopiedToken] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadLinks();
  }, [user, isMainLeader]);

  const loadLinks = async () => {
    setLoading(true);
    try {
      const link = await registrationService.getMyLink(user);
      setLinkData(link);
    } catch (err) {
      console.warn('Failed to load registration link:', err);
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = (url, tokenKey) => {
    if (!url) return;
    navigator.clipboard.writeText(url);
    setCopiedToken(tokenKey);
    setTimeout(() => setCopiedToken(''), 2500);
  };

  if (loading) {
    return (
      <Card className="animate-pulse p-6">
        <div className="h-6 bg-gray-200 rounded w-1/3 mb-4" />
        <div className="h-10 bg-gray-100 rounded w-full" />
      </Card>
    );
  }

  const primaryToken = linkData?.registration_token || (isMainLeader ? 'all' : 'wl-a');
  const linkUrl = linkData?.shareable_url || `${window.location.origin}/register/${primaryToken}`;
  const isCopied = copiedToken === primaryToken;

  return (
    <Card
      hover={true}
      className="border-2 border-gold-400/50 bg-gradient-to-br from-gold-50/80 via-white to-amber-50/50 shadow-soft-md space-y-4"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-gold-100 text-gold-800 text-[11px] font-extrabold uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-gold-600 shrink-0" />
            <span>
              {isMainLeader
                ? 'Main Leader • All-Access Registration Link'
                : 'Shareable Student Self-Registration Link'}
            </span>
          </div>
          <h3 className="text-lg font-extrabold text-[#4A4A4A]">
            {isMainLeader
              ? 'All Floors Registration Portal (Floor 4 & Floor 6)'
              : `Floor ${user?.assigned_floor || linkData?.assigned_floor || 4} Registration Portal`}
          </h3>
          <p className="text-xs text-gray-500">
            {isMainLeader
              ? 'Share this link with any student — they can select Floor 4 or Floor 6 and any available room without logging in.'
              : `Share this unique link with incoming residents. Floor ${user?.assigned_floor || linkData?.assigned_floor || 4} (Rooms ${formatRoomRangeLabel(user?.assigned_floor || linkData?.assigned_floor, linkData?.room_start, linkData?.room_end)}) will be automatically locked.`}
          </p>
        </div>

        <Badge variant="gold" size="md" className="shrink-0 font-bold w-fit">
          {isMainLeader
            ? 'Floors 4 & 6 • All Rooms'
            : `Rooms ${formatRoomRangeLabel(user?.assigned_floor || linkData?.assigned_floor, linkData?.room_start || '401', linkData?.room_end || '409')}`}
        </Badge>
      </div>

      {/* Primary Shareable Link Box */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-white p-3 rounded-2xl border border-gold-200 shadow-inner">
        <div className="flex-1 min-w-0 w-full">
          <div className="text-[10px] uppercase font-bold text-gray-400">
            {isMainLeader ? 'All-Floors Registration URL' : 'Shareable Registration URL'}
          </div>
          <div className="text-xs sm:text-sm font-mono font-bold text-gold-700 break-all sm:truncate">
            {linkUrl}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto">
          <Button
            size="sm"
            onClick={() => copyToClipboard(linkUrl, primaryToken)}
            className={`flex-1 sm:flex-none font-bold text-xs ${
              isCopied ? 'bg-green-600 text-white' : 'bg-gold-500 hover:bg-gold-600 text-white'
            }`}
            icon={isCopied ? Check : Copy}
          >
            {isCopied ? 'Copied!' : 'Copy Link'}
          </Button>

          <a
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="p-2 rounded-xl bg-gray-100 text-gray-700 hover:bg-gold-100 hover:text-gold-700 transition-colors shrink-0"
            title="Open Registration Form"
          >
            <ExternalLink className="w-4 h-4" />
          </a>
        </div>
      </div>

      {/* Footer */}
      <div className="pt-3 border-t border-gold-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-gray-500">
        <span className="flex items-center gap-1 text-emerald-700 font-semibold break-all">
          <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          Permanent Role Link • Token:{' '}
          <code className="font-mono font-bold text-gray-700">{primaryToken}</code>
        </span>
        <span className="text-gray-400">No Login • No Approval Needed • Cap 2 (4000 &amp; 6000: Cap 6)</span>
      </div>
    </Card>
  );
};
