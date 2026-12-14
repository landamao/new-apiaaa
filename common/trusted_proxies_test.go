package common

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// The "any" keyword is what keeps the deployment independent of the CDN in
// use: no egress list to maintain, and no edit needed when the provider
// changes.
func TestResolveTrustedProxiesAny(t *testing.T) {
	for _, raw := range []string{"any", "ANY", " * ", "all"} {
		proxies, usedDefaults, err := ResolveTrustedProxies(raw)
		require.NoError(t, err, raw)
		assert.False(t, usedDefaults, raw)
		assert.Equal(t, allProxyCIDRs, proxies, raw)
		assert.True(t, TrustsEveryPeer(proxies), raw)
	}
}

func TestResolveTrustedProxiesKeepsExplicitLists(t *testing.T) {
	proxies, usedDefaults, err := ResolveTrustedProxies("203.0.113.7, 198.51.100.0/24")
	require.NoError(t, err)
	assert.False(t, usedDefaults)
	assert.Equal(t, []string{"203.0.113.7", "198.51.100.0/24"}, proxies)
	assert.False(t, TrustsEveryPeer(proxies), "an explicit list must not be mistaken for trust-all")
}

func TestResolveTrustedProxiesDefaultsAndNone(t *testing.T) {
	proxies, usedDefaults, err := ResolveTrustedProxies("")
	require.NoError(t, err)
	assert.True(t, usedDefaults)
	assert.Equal(t, defaultTrustedProxyCIDRs, proxies)
	assert.False(t, TrustsEveryPeer(proxies), "defaults stay limited to private and loopback ranges")

	proxies, usedDefaults, err = ResolveTrustedProxies("none")
	require.NoError(t, err)
	assert.False(t, usedDefaults)
	assert.Nil(t, proxies)

	_, _, err = ResolveTrustedProxies("none,203.0.113.7")
	assert.Error(t, err, "none must be used alone")
}
