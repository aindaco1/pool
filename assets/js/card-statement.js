// Shared by the dashboard preview and the Worker at charge time. The automatic
// name must fit even when the shared account uses a ten-character prefix.
(function() {
  function campaignCardName(title, fallback, limit) {
    var name = String(title || '').normalize('NFKD').toUpperCase()
      .replace(/[^A-Z0-9]/g, '').slice(0, limit);
    if (!/[A-Z]/.test(name)) return fallback;
    var brand = fallback.replace(/^THE /, '').replace(/[^A-Z0-9]/g, '');
    if (!brand || name.endsWith(brand) || name.length + brand.length > limit) return name;
    return name + (name.length + brand.length < limit ? '-' : '') + brand;
  }

  if (typeof module !== 'undefined') module.exports = campaignCardName;
  else window.PoolCampaignCardName = campaignCardName;
})();
