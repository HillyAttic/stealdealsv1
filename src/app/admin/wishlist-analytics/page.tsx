'use client';

import { useState, useEffect } from 'react';
import { FaHeart, FaUsers, FaChartBar, FaArrowUp, FaEye, FaDownload, FaClock, FaFire, FaStar, FaBolt, FaMapMarkerAlt, FaUserClock, FaCheck } from 'react-icons/fa';
import Link from 'next/link';

interface WishlistProperty {
  propertyId: string;
  count: number;
  property?: {
    title: string;
    location: string;
    price: number;
    type: string;
    imageUrl?: string;
  };
}

interface RecentActivity {
  userId: string;
  userName?: string;
  userEmail?: string;
  action: 'add' | 'remove';
  propertyId: string;
  timestamp: string;
}

interface MostActiveUser {
  userId: string;
  userName?: string;
  userEmail?: string;
  wishlistCount: number;
  lastActivity?: string;
}

interface WishlistStats {
  totalUsers: number;
  usersWithWishlists: number;
  totalWishlistItems: number;
  averageWishlistSize: number;
  topWishlistedProperties: WishlistProperty[];
  wishlistsByPriority: {
    low: number;
    medium: number;
    high: number;
  };
  recentActivity: RecentActivity[];
  userEngagementMetrics: {
    mostActiveUsers: MostActiveUser[];
    averageItemsPerUser: number;
    engagementDistribution: {
      '1-5': number;
      '6-10': number;
      '11-20': number;
      '20+': number;
    };
  };
  activityTrends: {
    totalActivitiesToday: number;
    addActionsToday: number;
    removeActionsToday: number;
    dailyActivityTrend: Array<{
      date: string;
      totalActivities: number;
      adds: number;
      removes: number;
    }>;
    hourlyPattern: Array<{
      hour: number;
      activities: number;
    }>;
  };
  realTimeMetrics: {
    activeUsersLastHour: number;
    propertiesAddedLastHour: number;
    propertiesRemovedLastHour: number;
    popularPropertyTypes: Array<{
      type: string;
      count: number;
      percentage: number;
    }>;
    locationTrends: Array<{
      location: string;
      count: number;
      percentage: number;
    }>;
  };
}

const SHELL = 'cobalt-page';

// One shared ramp for list dots, mirroring the dashboard's legend colors.
const DOTS = [
  '--color-accent-deep', '--color-accent-2', '--color-accent', '--color-glyph-3',
  '--color-glyph-4', '--color-graphite-muted', '--color-ink-2', '--color-muted',
];

const PRIORITY_DOTS: Record<string, string> = {
  High: '--color-error',
  Medium: '--color-glyph-4',
  Low: '--color-rule-2',
};

export default function WishlistAnalyticsPage() {
  const [stats, setStats] = useState<WishlistStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [migrationResult, setMigrationResult] = useState<{ usersMigrated: number; itemsMigrated: number } | null>(null);

  // Fetch wishlist statistics
  const fetchWishlistStats = async (showRefresh = false) => {
    try {
      setIsLoading(!showRefresh);
      setRefreshing(showRefresh);
      setError(null);

      const response = await fetch('/api/admin/wishlist-stats?includeActivity=true&includeUserDetails=false&topLimit=8&activityLimit=10', {
        method: 'GET',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json'
        }
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to fetch wishlist statistics');
      }

      // Normalize stats to ensure all nested objects have safe defaults
      const rawStats = data.stats;
      const normalizedStats: WishlistStats = {
        ...rawStats,
        wishlistsByPriority: rawStats.wishlistsByPriority || { low: 0, medium: 0, high: 0 },
        userEngagementMetrics: {
          mostActiveUsers: [],
          averageItemsPerUser: 0,
          engagementDistribution: { '1-5': 0, '6-10': 0, '11-20': 0, '20+': 0 },
          ...(rawStats.userEngagementMetrics || {}),
        },
        activityTrends: {
          totalActivitiesToday: 0,
          addActionsToday: 0,
          removeActionsToday: 0,
          dailyActivityTrend: [],
          hourlyPattern: [],
          ...(rawStats.activityTrends || {}),
        },
        realTimeMetrics: {
          activeUsersLastHour: 0,
          propertiesAddedLastHour: 0,
          propertiesRemovedLastHour: 0,
          popularPropertyTypes: [],
          locationTrends: [],
          ...(rawStats.realTimeMetrics || {}),
        },
      };

      setStats(normalizedStats);
      setLastUpdated(new Date());
      setError(null); // Clear any previous errors on successful fetch
    } catch (err) {
      console.error('Error fetching wishlist statistics:', err);
      setError(err instanceof Error ? err.message : 'Failed to load wishlist analytics');
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  // Migrate legacy RTDB data to Firestore
  const migrateLegacyData = async () => {
    if (!confirm('Migrate any legacy wishlist data from RTDB to Firestore? This will not affect existing Firestore data.')) {
      return;
    }

    setMigrating(true);
    try {
      const response = await fetch('/api/admin/migrate-wishlists', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dryRun: false }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Migration failed');
      }

      setMigrationResult({
        usersMigrated: data.usersMigrated || 0,
        itemsMigrated: data.totalItemsMigrated || 0,
      });

      // Refresh stats after migration
      await fetchWishlistStats(true);
    } catch (err) {
      console.error('Migration error:', err);
      alert('Migration failed: ' + (err instanceof Error ? err.message : 'Unknown error'));
    } finally {
      setMigrating(false);
    }
  };

  // Format date for display
  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  // Format price
  const formatPrice = (price: number) => {
    return price > 0 ? `₹${price.toLocaleString('en-IN')}` : 'Price on request';
  };

  // Safe percentage — returns 0 instead of NaN when denominator is 0
  const safePercent = (numerator: number, denominator: number) => {
    if (!denominator || denominator === 0) return 0;
    return Math.round((numerator / denominator) * 100);
  };

  // Export analytics data
  const exportAnalytics = () => {
    if (!stats) return;

    const csvData = [
      ['Wishlist Analytics Report', `Generated on ${new Date().toLocaleDateString('en-IN')}`],
      [''],
      ['Overview Metrics'],
      ['Total Users', stats.totalUsers],
      ['Users with Wishlists', stats.usersWithWishlists],
      ['Total Wishlist Items', stats.totalWishlistItems],
      ['Average Wishlist Size', stats.averageWishlistSize],
      [''],
      ['Top Wishlisted Properties'],
      ['Property ID', 'Title', 'Location', 'Type', 'Price', 'Wishlist Count'],
      ...stats.topWishlistedProperties.map(prop => [
        prop.propertyId,
        prop.property?.title || 'N/A',
        prop.property?.location || 'N/A',
        prop.property?.type || 'N/A',
        prop.property?.price ? formatPrice(prop.property.price) : 'N/A',
        prop.count
      ]),
      [''],
      ['Priority Distribution'],
      ['High Priority', stats.wishlistsByPriority.high],
      ['Medium Priority', stats.wishlistsByPriority.medium],
      ['Low Priority', stats.wishlistsByPriority.low],
      [''],
      ['Most Active Users'],
      ['User ID', 'User Name', 'Email', 'Wishlist Count'],
      ...stats.userEngagementMetrics.mostActiveUsers.slice(0, 10).map(user => [
        user.userId,
        user.userName || 'N/A',
        user.userEmail || 'N/A',
        user.wishlistCount
      ])
    ];

    const csvContent = csvData.map(row =>
      Array.isArray(row) ? row.map(cell => `"${cell || ''}"`).join(',') : `"${row}"`
    ).join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wishlist_analytics_${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  };

  // Auto-refresh functionality
  useEffect(() => {
    fetchWishlistStats();

    // Set up auto-refresh interval
    let refreshInterval: NodeJS.Timeout;

    if (autoRefreshEnabled) {
      refreshInterval = setInterval(() => {
        fetchWishlistStats(true); // Background refresh
      }, 300000); // Refresh every 5 minutes (reduced from 30s for performance)
    }

    // Cleanup function
    return () => {
      if (refreshInterval) {
        clearInterval(refreshInterval);
      }
    };
  }, [autoRefreshEnabled]);

  // Format last updated time
  const formatLastUpdated = (date: Date) => {
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diffInSeconds < 60) {
      return `${diffInSeconds} seconds ago`;
    } else if (diffInSeconds < 3600) {
      return `${Math.floor(diffInSeconds / 60)} minutes ago`;
    } else {
      return date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    }
  };

  if (isLoading && !stats) {
    return (
      <div data-theme="cobalt" className={SHELL}>
        <header className="page-head">
          <div>
            <div className="admin-skeleton h-7 w-52 mb-2" />
            <div className="admin-skeleton h-4 w-80" />
          </div>
        </header>
        <div className="stat-grid">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="panel stat">
              <div className="admin-skeleton h-3 w-24 mb-4" />
              <div className="admin-skeleton h-8 w-16" />
            </div>
          ))}
        </div>
        <div className="panel">
          <div className="admin-skeleton h-64 w-full" />
        </div>
      </div>
    );
  }

  if (error && !stats) {
    return (
      <div data-theme="cobalt" className={SHELL}>
        <header className="page-head">
          <div>
            <h1 className="page-title">Wishlist analytics</h1>
            <p className="page-sub">Real-time insights into user preferences and property popularity</p>
          </div>
        </header>
        <section className="panel">
          <div className="empty">
            <FaChartBar size={24} aria-hidden="true" />
            <p className="empty-title">Could not load analytics</p>
            <p className="empty-hint">{error}</p>
            <button onClick={() => fetchWishlistStats()} className="btn btn--primary">
              Try again
            </button>
          </div>
        </section>
      </div>
    );
  }

  if (!stats) {
    return (
      <div data-theme="cobalt" className={SHELL}>
        <header className="page-head">
          <div>
            <h1 className="page-title">Wishlist analytics</h1>
            <p className="page-sub">Real-time insights into user preferences and property popularity</p>
          </div>
        </header>
        <section className="panel">
          <div className="empty">
            <FaChartBar size={24} aria-hidden="true" />
            <p className="empty-title">No analytics data available</p>
            <p className="empty-hint">Check back later when users start creating wishlists.</p>
          </div>
        </section>
      </div>
    );
  }

  const engagementPct = safePercent(stats.usersWithWishlists, stats.totalUsers);
  const highPct = safePercent(stats.wishlistsByPriority.high, stats.totalWishlistItems);

  const statCards = [
    {
      label: 'Total Users',
      value: stats.totalUsers,
      icon: <FaUsers size={14} aria-hidden="true" />,
      foot: `${stats.usersWithWishlists} with wishlists (${engagementPct}%)`,
      share: engagementPct,
    },
    {
      label: 'Total Wishlist Items',
      value: stats.totalWishlistItems,
      icon: <FaHeart size={14} aria-hidden="true" />,
      foot: `Avg ${stats.averageWishlistSize} per user`,
      share: null,
    },
    {
      label: 'High Priority Items',
      value: stats.wishlistsByPriority.high,
      icon: <FaStar size={14} aria-hidden="true" />,
      foot: `${highPct}% of total`,
      share: highPct,
    },
    {
      label: 'Engagement Rate',
      value: `${engagementPct}%`,
      icon: <FaArrowUp size={14} aria-hidden="true" />,
      foot: 'Users with active wishlists',
      share: engagementPct,
    },
  ];

  const priorityRows = [
    { label: 'High priority', count: stats.wishlistsByPriority.high },
    { label: 'Medium priority', count: stats.wishlistsByPriority.medium },
    { label: 'Low priority', count: stats.wishlistsByPriority.low },
  ];

  const engagementRows = Object.entries(stats.userEngagementMetrics.engagementDistribution);

  const todayMetrics = [
    { label: 'Total activities', value: stats.activityTrends.totalActivitiesToday },
    { label: 'Properties added', value: stats.activityTrends.addActionsToday },
    { label: 'Properties removed', value: stats.activityTrends.removeActionsToday },
  ];

  const lastHourMetrics = [
    { label: 'Active users', value: stats.realTimeMetrics.activeUsersLastHour },
    { label: 'Properties added', value: stats.realTimeMetrics.propertiesAddedLastHour },
    { label: 'Properties removed', value: stats.realTimeMetrics.propertiesRemovedLastHour },
  ];

  return (
    <div data-theme="cobalt" className={SHELL}>
      <header className="page-head">
        <div>
          <h1 className="page-title">Wishlist analytics</h1>
          <p className="page-sub">Real-time insights into user preferences and property popularity</p>
          {lastUpdated && (
            <p className="page-head-meta mt-2">
              Last updated {formatLastUpdated(lastUpdated)}
              {autoRefreshEnabled && (
                <>
                  <span className="dot" aria-hidden="true" />
                  <span>Live</span>
                </>
              )}
              {refreshing && !isLoading && (
                <>
                  <span className="spin" aria-hidden="true" />
                  <span>Updating…</span>
                </>
              )}
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setAutoRefreshEnabled(!autoRefreshEnabled)}
            aria-pressed={autoRefreshEnabled}
            className={`chip ${autoRefreshEnabled ? 'is-active' : ''}`}
          >
            Auto-refresh {autoRefreshEnabled ? 'on' : 'off'}
          </button>
          <button
            onClick={() => fetchWishlistStats(true)}
            disabled={refreshing}
            className="btn"
          >
            {refreshing ? <span className="spin" aria-hidden="true" /> : <FaClock aria-hidden="true" />}
            Refresh
          </button>
          <button onClick={exportAnalytics} className="btn btn--primary">
            <FaDownload aria-hidden="true" />
            Export CSV
          </button>
          <button
            onClick={migrateLegacyData}
            disabled={migrating}
            className="btn"
            title="Migrate any legacy RTDB wishlist data to Firestore"
          >
            {migrating ? <span className="spin" aria-hidden="true" /> : <FaBolt aria-hidden="true" />}
            Migrate data
          </button>
        </div>
      </header>

      {migrationResult && (
        <div className="cobalt-success">
          <FaCheck aria-hidden="true" />
          <p>
            Migration complete: {migrationResult.usersMigrated} users, {migrationResult.itemsMigrated} items migrated to Firestore.
          </p>
        </div>
      )}

      {error && (
        <div className="cobalt-error cobalt-error--banner">{error}</div>
      )}

      {/* Overview statistics */}
      <div className="stat-grid">
        {statCards.map((card) => (
          <div key={card.label} className="panel stat">
            <p className="stat-label">
              {card.icon}
              {card.label}
            </p>
            <p className="stat-value">{card.value}</p>
            <p className="stat-foot">{card.foot}</p>
            {card.share !== null && (
              <div className="stat-meter" aria-hidden="true">
                <span style={{ width: `${card.share}%` }} />
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Distributions */}
      <div className="chart-pair">
        <section className="panel">
          <header className="panel-head">
            <FaStar className="panel-icon" size={16} aria-hidden="true" />
            <div>
              <h2 className="panel-title">Wishlist priority distribution</h2>
              <p className="panel-sub">Saves by priority tier</p>
            </div>
          </header>
          <ul className="legend">
            {priorityRows.map((row) => (
              <li key={row.label} className="legend-row">
                <span
                  className="legend-dot"
                  aria-hidden="true"
                  style={{ background: `var(${PRIORITY_DOTS[row.label.split(' ')[0]]})` }}
                />
                <span className="legend-label">{row.label}</span>
                <span className="legend-value">{row.count}</span>
                <span className="badge">
                  {safePercent(row.count, stats.totalWishlistItems)}%
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel">
          <header className="panel-head">
            <FaUsers className="panel-icon" size={16} aria-hidden="true" />
            <div>
              <h2 className="panel-title">User engagement distribution</h2>
              <p className="panel-sub">Users grouped by wishlist size</p>
            </div>
          </header>
          <ul className="legend">
            {engagementRows.map(([range, count], i) => (
              <li key={range} className="legend-row">
                <span
                  className="legend-dot"
                  aria-hidden="true"
                  style={{ background: `var(${DOTS[i % DOTS.length]})` }}
                />
                <span className="legend-label">{range} items</span>
                <span className="legend-value">{count}</span>
                <span className="badge">
                  {safePercent(count, stats.usersWithWishlists)}% of users
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Activity */}
      <section className="panel mb-6">
        <header className="panel-head">
          <FaChartBar className="panel-icon" size={16} aria-hidden="true" />
          <div>
            <h2 className="panel-title">Wishlist activity</h2>
            <p className="panel-sub">Add and remove actions today, with the last hour in context</p>
          </div>
        </header>
        <div className="quick-stats">
          {todayMetrics.map((metric) => (
            <div key={metric.label} className="quick-stat">
              <p className="quick-stat-value">{metric.value}</p>
              <p className="quick-stat-label">Today · {metric.label}</p>
            </div>
          ))}
        </div>
        <h3 className="detail-heading mt-6">Last hour</h3>
        <div className="quick-stats">
          {lastHourMetrics.map((metric) => (
            <div key={metric.label} className="quick-stat">
              <p className="quick-stat-value">{metric.value}</p>
              <p className="quick-stat-label">{metric.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Top properties and most active users */}
      <div className="chart-pair">
        <section className="panel panel--flush">
          <div className="p-5 border-b border-gray-200">
            <h2 className="panel-title">Top wishlisted properties</h2>
            <p className="panel-sub">Ranked by number of saves</p>
          </div>
          {stats.topWishlistedProperties.length === 0 ? (
            <div className="empty p-6">
              <FaFire size={24} aria-hidden="true" />
              <p className="empty-title">No wishlisted properties yet</p>
              <p className="empty-hint">Properties will appear here as users save them</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th className="w-12">#</th>
                    <th>Property</th>
                    <th className="hide-sm">Price</th>
                    <th className="is-right">Saved</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.topWishlistedProperties.slice(0, 5).map((property, index) => (
                    <tr key={property.propertyId}>
                      <td>
                        <span className="badge">{index + 1}</span>
                      </td>
                      <td>
                        <div className="identity">
                          <div className="admin-avatar">
                            <FaFire aria-hidden="true" />
                          </div>
                          <div className="identity-text">
                            <p className="identity-name">
                              {property.property?.title || `Property ${property.propertyId}`}
                            </p>
                            <p className="identity-mail">
                              {property.property?.location || 'Unknown location'} · {property.property?.type || 'Property'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="hide-sm nowrap">
                        <span className="cell-value">
                          {property.property?.price ? formatPrice(property.property.price) : '—'}
                        </span>
                      </td>
                      <td className="is-right">
                        <span className="badge badge--accent">
                          <FaHeart aria-hidden="true" />
                          {property.count}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {stats.topWishlistedProperties.length > 5 && (
            <p className="page-count px-5 py-3">
              And {stats.topWishlistedProperties.length - 5} more properties…
            </p>
          )}
        </section>

        <section className="panel panel--flush">
          <div className="p-5 border-b border-gray-200">
            <h2 className="panel-title">Most active users</h2>
            <p className="panel-sub">Ranked by wishlist size</p>
          </div>
          {stats.userEngagementMetrics.mostActiveUsers.length === 0 ? (
            <div className="empty p-6">
              <FaUsers size={24} aria-hidden="true" />
              <p className="empty-title">No user activity yet</p>
              <p className="empty-hint">Engaged users will appear here</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th className="w-12">#</th>
                    <th>User</th>
                    <th className="is-right">Saved</th>
                    <th className="is-right">View</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.userEngagementMetrics.mostActiveUsers.slice(0, 5).map((user, index) => (
                    <tr key={user.userId}>
                      <td>
                        <span className="badge">{index + 1}</span>
                      </td>
                      <td>
                        <div className="identity">
                          <div className="admin-avatar">
                            <FaUsers aria-hidden="true" />
                          </div>
                          <div className="identity-text">
                            <p className="identity-name">{user.userName || 'Anonymous User'}</p>
                            <p className="identity-mail">
                              {user.userEmail && !user.userEmail.includes('@system.local')
                                ? user.userEmail
                                : `${user.userName?.toLowerCase().replace(/\s+/g, '.') || 'user'}@verified.user`}
                            </p>
                            <p className="identity-id">ID: {user.userId.substring(0, 12)}…</p>
                          </div>
                        </div>
                      </td>
                      <td className="is-right">
                        <span className="badge badge--accent">
                          <FaHeart aria-hidden="true" />
                          {user.wishlistCount}
                        </span>
                      </td>
                      <td className="is-right">
                        <Link
                          href={`/admin/users/${user.userId}?tab=wishlist`}
                          className="icon-link"
                          title="View user's wishlist"
                          aria-label={`View ${user.userName || 'user'}'s wishlist`}
                        >
                          <FaEye aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      {/* Types and locations */}
      <div className="chart-pair">
        <section className="panel">
          <header className="panel-head">
            <FaBolt className="panel-icon" size={16} aria-hidden="true" />
            <div>
              <h2 className="panel-title">Popular property types</h2>
              <p className="panel-sub">Share of wishlist saves by type</p>
            </div>
          </header>
          {stats.realTimeMetrics.popularPropertyTypes.length === 0 ? (
            <div className="empty">
              <FaBolt size={24} aria-hidden="true" />
              <p className="empty-title">No type data</p>
              <p className="empty-hint">Add properties to see the breakdown</p>
            </div>
          ) : (
            <ul className="legend">
              {stats.realTimeMetrics.popularPropertyTypes.slice(0, 6).map((type, index) => (
                <li key={type.type} className="legend-row">
                  <span
                    className="legend-dot"
                    aria-hidden="true"
                    style={{ background: `var(${DOTS[index % DOTS.length]})` }}
                  />
                  <span className="legend-label">{type.type}</span>
                  <span className="legend-value">{type.count}</span>
                  <span className="badge">{type.percentage}%</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="panel">
          <header className="panel-head">
            <FaMapMarkerAlt className="panel-icon" size={16} aria-hidden="true" />
            <div>
              <h2 className="panel-title">Top locations</h2>
              <p className="panel-sub">Share of wishlist saves by location</p>
            </div>
          </header>
          {stats.realTimeMetrics.locationTrends.length === 0 ? (
            <div className="empty">
              <FaMapMarkerAlt size={24} aria-hidden="true" />
              <p className="empty-title">No location data</p>
              <p className="empty-hint">Add properties to see location trends</p>
            </div>
          ) : (
            <ul className="legend">
              {stats.realTimeMetrics.locationTrends.slice(0, 6).map((location, index) => (
                <li key={location.location} className="legend-row">
                  <span
                    className="legend-dot"
                    aria-hidden="true"
                    style={{ background: `var(${DOTS[index % DOTS.length]})` }}
                  />
                  <span className="legend-label">{location.location}</span>
                  <span className="legend-value">{location.count}</span>
                  <span className="badge">{location.percentage}%</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* 7-day trend and recent activity */}
      <div className="chart-pair">
        <section className="panel panel--flush">
          <div className="p-5 border-b border-gray-200">
            <h2 className="panel-title">7-day activity trend</h2>
            <p className="panel-sub">Adds and removes per day</p>
          </div>
          {stats.activityTrends.dailyActivityTrend.length === 0 ? (
            <div className="empty p-6">
              <FaClock size={24} aria-hidden="true" />
              <p className="empty-title">No trend data</p>
              <p className="empty-hint">Activity will appear as users save properties</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th className="is-right">Added</th>
                    <th className="is-right">Removed</th>
                    <th className="is-right">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.activityTrends.dailyActivityTrend.map((day) => (
                    <tr key={day.date}>
                      <td className="nowrap">
                        {new Date(day.date).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                      </td>
                      <td className="is-right">
                        <span className="badge badge--accent">+{day.adds}</span>
                      </td>
                      <td className="is-right">
                        <span className="badge badge--error">−{day.removes}</span>
                      </td>
                      <td className="is-right">
                        <span className="num">{day.totalActivities}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="panel panel--flush">
          <div className="p-5 border-b border-gray-200">
            <h2 className="panel-title">Recent wishlist activity</h2>
            <p className="panel-sub">The latest saves and removals</p>
          </div>
          {stats.recentActivity.length === 0 ? (
            <div className="empty p-6">
              <FaUserClock size={24} aria-hidden="true" />
              <p className="empty-title">No recent activity</p>
              <p className="empty-hint">Activity will appear here as users add or remove properties</p>
            </div>
          ) : (
            <div className="table-scroll">
              <table className="data-table data-table--compact">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Action</th>
                    <th className="hide-sm">Property</th>
                    <th className="is-right">When</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.recentActivity.slice(0, 10).map((activity, index) => (
                    <tr key={`${activity.userId}-${activity.propertyId}-${index}`}>
                      <td>
                        <div className="identity">
                          <div className="admin-avatar">
                            <FaUserClock aria-hidden="true" />
                          </div>
                          <div className="identity-text">
                            <p className="identity-name">{activity.userName || 'Anonymous User'}</p>
                            <p className="identity-mail">
                              {activity.userEmail && !activity.userEmail.includes('@system.local')
                                ? activity.userEmail
                                : `${activity.userName?.toLowerCase().replace(/\s+/g, '.') || 'user'}@verified.user`}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className={activity.action === 'add' ? 'badge badge--accent' : 'badge badge--error'}>
                          {activity.action === 'add' ? 'Added' : 'Removed'}
                        </span>
                      </td>
                      <td className="hide-sm">
                        <span className="fid">{activity.propertyId.substring(0, 8)}…</span>
                      </td>
                      <td className="is-right nowrap muted-note">{formatDate(activity.timestamp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
