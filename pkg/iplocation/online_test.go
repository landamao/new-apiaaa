package iplocation

import (
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

// setOnlineEnabled flips the online switch for one test.
func setOnlineEnabled(t *testing.T, enabled bool) {
	t.Helper()
	common.OptionMapRWMutex.Lock()
	if common.OptionMap == nil {
		common.OptionMap = make(map[string]string)
	}
	previous, had := common.OptionMap["IpLocationOnlineEnabled"]
	common.OptionMap["IpLocationOnlineEnabled"] = boolText(enabled)
	common.OptionMapRWMutex.Unlock()
	t.Cleanup(func() {
		common.OptionMapRWMutex.Lock()
		if had {
			common.OptionMap["IpLocationOnlineEnabled"] = previous
		} else {
			delete(common.OptionMap, "IpLocationOnlineEnabled")
		}
		common.OptionMapRWMutex.Unlock()
	})
}

func boolText(value bool) string {
	if value {
		return "true"
	}
	return "false"
}

func TestOnlineLookupIsOffUnlessEnabled(t *testing.T) {
	setOnlineEnabled(t, false)
	assert.False(t, OnlineEnabled())
	// IPv6 has no offline answer; with the online lookup off it stays empty.
	assert.Equal(t, "", Lookup("2001:4860:4860::8888"))
}

// Online is the chosen source: the service answer wins over the embedded
// database, and the database only answers when the service gives nothing.
func TestOnlineAnswerWinsOverOfflineLookup(t *testing.T) {
	setOnlineEnabled(t, true)
	onlineCacheMu.Lock()
	onlineCache = make(map[string]onlineAnswer)
	onlineCacheMu.Unlock()
	previous := lookupOnline
	lookupOnline = func(string) string { return "美国 California El Segundo Blinkoh" }
	t.Cleanup(func() { lookupOnline = previous })

	assert.Equal(t, "美国 California El Segundo Blinkoh", Lookup("114.114.114.114"))

	// Drop the cached service answer so the offline fallback is exercised.
	onlineCacheMu.Lock()
	onlineCache = make(map[string]onlineAnswer)
	onlineCacheMu.Unlock()
	lookupOnline = func(string) string { return "" }
	assert.Equal(t, "中国 江苏省 南京市 南京新锋信息", Lookup("114.114.114.114"),
		"the offline database answers when the service cannot")
}

func TestOnlineAnswerIsCached(t *testing.T) {
	setOnlineEnabled(t, true)
	previous := lookupOnline
	calls := 0
	lookupOnline = func(string) string {
		calls++
		return "日本 东京"
	}
	t.Cleanup(func() { lookupOnline = previous })
	now := time.Now()
	onlineCacheMu.Lock()
	onlineCache = map[string]onlineAnswer{
		"203.0.113.9": {place: "日本 东京", expiresAt: now.Add(time.Hour)},
	}
	onlineCacheMu.Unlock()
	t.Cleanup(func() {
		onlineCacheMu.Lock()
		onlineCache = make(map[string]onlineAnswer)
		onlineCacheMu.Unlock()
	})

	assert.Equal(t, "日本 东京", resolve("203.0.113.9", now))

	onlineCacheMu.Lock()
	onlineCache["203.0.113.9"] = onlineAnswer{place: "旧的答案", expiresAt: now.Add(-time.Minute)}
	onlineCacheMu.Unlock()
	// An expired answer is never reused: the lookup goes out again, so the
	// stale place cannot come back.
	assert.Equal(t, "日本 东京", resolve("203.0.113.9", now))
	assert.Equal(t, 1, calls)
}

func TestFormatPlace(t *testing.T) {
	require.Equal(t, "中国 湖北省 襄阳市 电信", formatPlace("中国", "湖北省", "襄阳市", "电信"))
	assert.Equal(t, "中国 北京市", formatPlace("中国", "北京市", "北京市", ""))
	assert.Equal(t, "", formatPlace("", ""))
}

func TestUAPIRegionAndCarrier(t *testing.T) {
	const ip = "203.0.113.8"
	assert.Equal(t, "中国 香港 CDN1", parseUAPI(ip, []byte(`{"ip":"203.0.113.8","region":"中国 香港 香港","llc":"CDN1","isp":"Cloudie Limited"}`)))
	assert.Equal(t, "美国 California El Segundo N963", parseUAPI(ip, []byte(`{"ip":"203.0.113.8","region":"美国 California El Segundo","isp":"N963"}`)))
	assert.Empty(t, parseUAPI(ip, []byte(`{"code":"INVALID_PARAMETER"}`)))
	assert.Empty(t, parseUAPI(ip, []byte(`{"ip":"203.0.113.9","region":"错误地址"}`)))
}
