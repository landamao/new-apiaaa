package iplocation

import (
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/common"
	"golang.org/x/sync/singleflight"
)

// onlineEndpoint is the IP information service at uapis.cn. It answers a single
// address without an API key and returns a region plus a carrier.
const onlineEndpoint = "https://uapis.cn/api/v1/network/ipinfo?ip="

// onlineTimeout bounds one lookup so a slow service cannot hold a log page.
const onlineTimeout = 2500 * time.Millisecond

// onlineCacheTTL keeps an answer long enough to avoid repeating a query for
// the same address across log pages.
const onlineCacheTTL = 6 * time.Hour

type onlineAnswer struct {
	place     string
	expiresAt time.Time
}

var (
	onlineCacheMu sync.RWMutex
	onlineCache   = make(map[string]onlineAnswer)
	// onlineInFlight collapses concurrent lookups of the same address.
	onlineInFlight singleflight.Group
)

// OnlineEnabled reports whether public addresses may be looked up
// online. The operator can turn it off to keep every user IP on this host.
func OnlineEnabled() bool {
	common.OptionMapRWMutex.RLock()
	raw := common.OptionMap["IpLocationOnlineEnabled"]
	common.OptionMapRWMutex.RUnlock()
	if raw == "" {
		return true
	}
	return strings.EqualFold(strings.TrimSpace(raw), "true")
}

func lookupOnlineCached(ip string, now time.Time) string {
	onlineCacheMu.RLock()
	cached, ok := onlineCache[ip]
	onlineCacheMu.RUnlock()
	if ok && now.Before(cached.expiresAt) {
		return cached.place
	}
	result, _, _ := onlineInFlight.Do(ip, func() (any, error) {
		onlineCacheMu.RLock()
		current, hit := onlineCache[ip]
		onlineCacheMu.RUnlock()
		if hit && now.Before(current.expiresAt) {
			return current.place, nil
		}
		place := lookupOnline(ip)
		ttl := onlineCacheTTL
		if place == "" {
			ttl = time.Minute
		}
		onlineCacheMu.Lock()
		if len(onlineCache) >= 10000 {
			clear(onlineCache)
		}
		onlineCache[ip] = onlineAnswer{place: place, expiresAt: now.Add(ttl)}
		onlineCacheMu.Unlock()
		return place, nil
	})
	return result.(string)
}

// lookupOnline is replaced in tests so no test reaches the network.
var lookupOnline = lookupOnlineService

// lookupOnlineService asks uapis.cn for one address. Any failure yields "", so
// a log page still renders when the service is unreachable.
func lookupOnlineService(ip string) string {
	client := &http.Client{Timeout: onlineTimeout, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}
	response, err := client.Get(onlineEndpoint + url.QueryEscape(ip))
	if err != nil {
		return ""
	}
	defer func() { _ = response.Body.Close() }()
	if response.StatusCode != http.StatusOK {
		return ""
	}
	body, err := io.ReadAll(io.LimitReader(response.Body, 8192))
	if err != nil {
		return ""
	}
	return parseUAPI(ip, body)
}

func parseUAPI(ip string, body []byte) string {
	var answer struct {
		IP     string `json:"ip"`
		Region string `json:"region"`
		Isp    string `json:"isp"`
		Llc    string `json:"llc"`
	}
	if err := common.Unmarshal(body, &answer); err != nil || !net.ParseIP(ip).Equal(net.ParseIP(answer.IP)) {
		return ""
	}
	// A failed lookup answers with {"code": ...} and no region.
	parts := strings.Fields(answer.Region)
	if len(parts) == 0 {
		return ""
	}
	carrier := strings.TrimSpace(answer.Llc)
	if carrier == "" {
		carrier = strings.TrimSpace(answer.Isp)
	}
	if carrier != "" {
		parts = append(parts, carrier)
	}
	return formatPlace(parts...)
}

// formatPlace joins the online answer parts, dropping empty and repeated ones.
func formatPlace(parts ...string) string {
	kept := make([]string, 0, len(parts))
	for _, part := range parts {
		part = strings.TrimSpace(part)
		if part == "" {
			continue
		}
		if len(kept) > 0 && kept[len(kept)-1] == part {
			continue
		}
		kept = append(kept, part)
	}
	return strings.Join(kept, " ")
}
