package model

import (
	"testing"

	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func seedLogFilterEntry(t *testing.T, ip string, other string) {
	t.Helper()
	require.NoError(t, LOG_DB.Create(&Log{
		UserId:    1,
		CreatedAt: 1000,
		Type:      LogTypeConsume,
		Ip:        ip,
		Other:     other,
	}).Error)
}

func TestLogFilterIpMatchesExactly(t *testing.T) {
	truncateTables(t)
	seedLogFilterEntry(t, "203.0.113.10", "")
	seedLogFilterEntry(t, "203.0.113.100", "")

	logs, total, err := GetAllLogs(LogFilter{Ip: "203.0.113.10"}, 0, 10)

	require.NoError(t, err)
	assert.EqualValues(t, 1, total)
	require.Len(t, logs, 1)
	assert.Equal(t, "203.0.113.10", logs[0].Ip)
}

func TestLogFilterClientMatchesStoredClientValues(t *testing.T) {
	truncateTables(t)
	seedLogFilterEntry(t, "203.0.113.10", `{"admin_info":{"client_agent":"Cursor 0.48.7","user_agent":"Cursor/0.48.7"}}`)
	seedLogFilterEntry(t, "203.0.113.11", `{"admin_info":{"client_agent":"Claude Code 1.2.3","user_agent":"claude-cli/1.2.3"}}`)
	seedLogFilterEntry(t, "203.0.113.12", `{"admin_info":{"user_agent":"SomeCustomClient/9.9"},"request_path":"/v1/chat/completions"}`)

	for _, tc := range []struct {
		name   string
		client string
		wantIp string
	}{
		{name: "normalized client name", client: "Cursor 0.48", wantIp: "203.0.113.10"},
		{name: "raw user agent", client: "claude-cli/1.2", wantIp: "203.0.113.11"},
		{name: "unrecognized client keeps raw user agent", client: "SomeCustomClient", wantIp: "203.0.113.12"},
	} {
		t.Run(tc.name, func(t *testing.T) {
			logs, total, err := GetAllLogs(LogFilter{Client: tc.client}, 0, 10)

			require.NoError(t, err)
			assert.EqualValues(t, 1, total)
			require.Len(t, logs, 1)
			assert.Equal(t, tc.wantIp, logs[0].Ip)
		})
	}

	t.Run("other fields do not match", func(t *testing.T) {
		logs, total, err := GetAllLogs(LogFilter{Client: "chat/completions"}, 0, 10)

		require.NoError(t, err)
		assert.EqualValues(t, 0, total)
		assert.Empty(t, logs)
	})
}

func TestLogFilterClientMatchesLiterally(t *testing.T) {
	truncateTables(t)
	seedLogFilterEntry(t, "203.0.113.10", `{"admin_info":{"user_agent":"Agent_100"}}`)
	seedLogFilterEntry(t, "203.0.113.11", `{"admin_info":{"user_agent":"AgentX100"}}`)
	seedLogFilterEntry(t, "203.0.113.12", `{"admin_info":{"user_agent":"Rate100%Real"}}`)

	underscore, total, err := GetAllLogs(LogFilter{Client: "Agent_100"}, 0, 10)
	require.NoError(t, err)
	assert.EqualValues(t, 1, total)
	require.Len(t, underscore, 1)
	assert.Equal(t, "203.0.113.10", underscore[0].Ip)

	percent, total, err := GetAllLogs(LogFilter{Client: "100%"}, 0, 10)
	require.NoError(t, err)
	assert.EqualValues(t, 1, total)
	require.Len(t, percent, 1)
	assert.Equal(t, "203.0.113.12", percent[0].Ip)
}

func TestLogFilterLikeValuesAreEscaped(t *testing.T) {
	assert.Equal(t, `a!%b!_c!!`, escapeLogLikeValue("a%b_c!"))
	assert.Equal(t, `a\%b\_c\\`, escapeClickHouseLikeValue(`a%b_c\`))
}
