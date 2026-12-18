package controller

import (
	"fmt"
	"testing"
	"time"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
)

func TestAdminLogSearchFiltersByIpAndClient(t *testing.T) {
	gin.SetMode(gin.TestMode)
	db, _ := newAuditTestDatabase(t, "sqlite", "")
	useLogExportDatabases(t, db, db, common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	pool, err := db.DB()
	require.NoError(t, err)
	t.Cleanup(func() { _ = pool.Close() })
	require.NoError(t, db.AutoMigrate(&model.Channel{}, &model.Log{}))
	now := time.Now().Unix()
	logs := []model.Log{
		{UserId: 1, Username: "alice", CreatedAt: now, Type: model.LogTypeConsume, Ip: "10.0.0.7", RequestId: "cursor", Other: `{"admin_info":{"client_agent":"Cursor 0.48.7","user_agent":"Cursor/0.48.7"}}`},
		{UserId: 1, Username: "alice", CreatedAt: now - 1, Type: model.LogTypeConsume, Ip: "10.0.0.70", RequestId: "claude", Other: `{"admin_info":{"client_agent":"Claude Code 1.2.3","user_agent":"claude-cli/1.2.3"}}`},
	}
	require.NoError(t, db.Create(&logs).Error)
	query := fmt.Sprintf("start_timestamp=%d&end_timestamp=%d", now-60, now+60)

	totalOf := func(lines []map[string]any) int {
		t.Helper()
		require.Len(t, lines, 1)
		require.Equal(t, true, lines[0]["success"])
		return int(lines[0]["data"].(map[string]any)["total"].(float64))
	}

	t.Run("ip matches exactly", func(t *testing.T) {
		lines := callLogHandler(t, GetAllLogs, 3, common.RoleAdminUser, query+"&ip=10.0.0.7")
		assert.Equal(t, 1, totalOf(lines))
		items := lines[0]["data"].(map[string]any)["items"].([]any)
		require.Len(t, items, 1)
		assert.Equal(t, "cursor", items[0].(map[string]any)["request_id"])
	})

	t.Run("client contains raw user agent", func(t *testing.T) {
		lines := callLogHandler(t, GetAllLogs, 3, common.RoleAdminUser, query+"&client=claude-cli")
		assert.Equal(t, 1, totalOf(lines))
		items := lines[0]["data"].(map[string]any)["items"].([]any)
		require.Len(t, items, 1)
		assert.Equal(t, "claude", items[0].(map[string]any)["request_id"])
	})

	t.Run("client contains normalized client name", func(t *testing.T) {
		lines := callLogHandler(t, GetAllLogs, 3, common.RoleAdminUser, query+"&client=Cursor%200.48")
		assert.Equal(t, 1, totalOf(lines))
	})

	t.Run("export applies the same filters", func(t *testing.T) {
		lines := callLogHandler(t, ExportAllLogs, 3, common.RoleAdminUser, query+"&ip=10.0.0.7")
		require.Len(t, lines, 2)
		assert.Equal(t, []any{"cursor"}, exportedRequestIds(lines))
	})

	t.Run("personal log list ignores admin-only filters", func(t *testing.T) {
		lines := callLogHandler(t, GetUserLogs, 1, common.RoleCommonUser, query+"&ip=10.0.0.7&client=claude-cli")
		assert.Equal(t, 2, totalOf(lines))
	})
}
