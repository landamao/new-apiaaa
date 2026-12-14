package common

import (
	"errors"
	"fmt"
	"strings"

	"github.com/gin-gonic/gin"
)

// allProxyCIDRs is what the "any" keyword expands to. Every peer counts as a
// proxy, so gin skips the whole forwarding chain and keeps its leftmost entry:
// the original client, no matter how many CDN hops sit in front of this server.
// It makes the deployment independent of which CDN is in use and of that CDN's
// published egress ranges.
var allProxyCIDRs = []string{"0.0.0.0/0", "::/0"}

var defaultTrustedProxyCIDRs = []string{
	"127.0.0.0/8",
	"::1",
	"10.0.0.0/8",
	"172.16.0.0/12",
	"192.168.0.0/16",
	"fc00::/7",
}

// ResolveTrustedProxies parses TRUSTED_PROXIES without applying it to an
// engine. The returned slice can be reused by the outer and plugin engines.
func ResolveTrustedProxies(raw string) (trustedProxies []string, usedDefaults bool, err error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return append([]string(nil), defaultTrustedProxyCIDRs...), true, nil
	}
	if strings.EqualFold(raw, "none") {
		return nil, false, nil
	}
	// Moving between CDN providers would otherwise mean editing this list every
	// time, and some providers do not publish complete egress ranges.
	switch strings.ToLower(raw) {
	case "any", "*", "all":
		return append([]string(nil), allProxyCIDRs...), false, nil
	}

	parts := strings.Split(raw, ",")
	trustedProxies = make([]string, 0, len(parts))
	for _, part := range parts {
		trustedProxy := strings.TrimSpace(part)
		if trustedProxy == "" {
			continue
		}
		if strings.EqualFold(trustedProxy, "none") {
			return nil, false, errors.New("TRUSTED_PROXIES=none must be used alone")
		}
		trustedProxies = append(trustedProxies, trustedProxy)
	}
	if len(trustedProxies) == 0 {
		return nil, false, errors.New("TRUSTED_PROXIES does not contain an IP address or CIDR")
	}
	return trustedProxies, false, nil
}

func ConfigureTrustedProxies(engine *gin.Engine, trustedProxies []string) error {
	if err := engine.SetTrustedProxies(trustedProxies); err != nil {
		return fmt.Errorf("invalid TRUSTED_PROXIES: %w", err)
	}
	return nil
}

// TrustsEveryPeer reports whether the resolved list trusts arbitrary peers, so
// callers can warn that the forwarding chain is taken at face value.
func TrustsEveryPeer(trustedProxies []string) bool {
	for _, wanted := range allProxyCIDRs {
		found := false
		for _, candidate := range trustedProxies {
			if candidate == wanted {
				found = true
				break
			}
		}
		if !found {
			return false
		}
	}
	return true
}
