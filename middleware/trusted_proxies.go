package middleware

import (
	"log"
	"os"

	"github.com/QuantumNous/new-api/common"
	"github.com/gin-gonic/gin"
)

func ConfigureTrustedProxies(engine *gin.Engine) error {
	trustedProxies, usedDefaults, err := common.ResolveTrustedProxies(os.Getenv("TRUSTED_PROXIES"))
	if err != nil {
		return err
	}
	if usedDefaults {
		log.Print(common.LogText("WARNING: TRUSTED_PROXIES is unset or blank; trusting loopback, RFC 1918, and IPv6 ULA proxy addresses for compatibility. Set TRUSTED_PROXIES=none to trust no proxies, or configure explicit proxy IPs/CIDRs to replace these defaults."))
	} else if common.TrustsEveryPeer(trustedProxies) {
		log.Print(common.LogText("WARNING: TRUSTED_PROXIES=%s trusts every peer, so the forwarding chain is taken at face value and any number of CDN hops still resolves to the original client. This is only safe while this port is not reachable from the internet; if the origin is ever exposed directly, switch to explicit proxy CIDRs.", os.Getenv("TRUSTED_PROXIES")))
	}
	return common.ConfigureTrustedProxies(engine, trustedProxies)
}
