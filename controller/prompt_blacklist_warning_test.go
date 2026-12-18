package controller

import (
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/relaykit/types"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestCheckPromptBlacklistWarnModeRecordsWarningLog(t *testing.T) {
	gin.SetMode(gin.TestMode)
	database, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	require.NoError(t, err)
	sqlDB, err := database.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	require.NoError(t, database.AutoMigrate(&model.Log{}))

	previousDB, previousLogDB := model.DB, model.LOG_DB
	previousOptions := common.OptionMap
	previousRedisEnabled := common.RedisEnabled
	previousMainDatabaseType := common.MainDatabaseType()
	previousLogDatabaseType := common.LogDatabaseType()
	model.DB, model.LOG_DB = database, database
	common.RedisEnabled = false
	common.SetDatabaseTypes(common.DatabaseTypeSQLite, common.DatabaseTypeSQLite)
	common.OptionMap = map[string]string{
		service.PromptBlacklistOptionKey:     `["做爱","高潮"]`,
		service.PromptBlacklistModeOptionKey: "warn",
	}
	t.Cleanup(func() {
		model.DB, model.LOG_DB = previousDB, previousLogDB
		common.OptionMap = previousOptions
		common.RedisEnabled = previousRedisEnabled
		common.SetDatabaseTypes(previousMainDatabaseType, previousLogDatabaseType)
		require.NoError(t, sqlDB.Close())
	})

	recorder := httptest.NewRecorder()
	ctx, _ := gin.CreateTestContext(recorder)
	ctx.Request = httptest.NewRequest(http.MethodPost, "/v1/chat/completions", nil)
	ctx.Request.RemoteAddr = "192.0.2.10:1234"
	ctx.Set("id", 7)
	ctx.Set("username", "log-owner")
	ctx.Set("token_name", "test-token")
	ctx.Set("token_id", 11)
	ctx.Set("group", "default")
	ctx.Set(common.RequestIdKey, "req-warning-1")

	info := &relaycommon.RelayInfo{
		UserId:          7,
		TokenId:         11,
		OriginModelName: "gpt-test",
	}

	require.Nil(t, checkPromptBlacklist(ctx, info, "这是一段包含做爱的提示词"))

	var stored model.Log
	require.NoError(t, database.First(&stored).Error)
	assert.Equal(t, model.LogTypePromptWarning, stored.Type)
	assert.Equal(t, 7, stored.UserId)
	assert.Equal(t, "log-owner", stored.Username)
	assert.Equal(t, "test-token", stored.TokenName)
	assert.Equal(t, 11, stored.TokenId)
	assert.Equal(t, "gpt-test", stored.ModelName)
	assert.Equal(t, "default", stored.Group)
	assert.Equal(t, "192.0.2.10", stored.Ip)
	assert.Equal(t, "req-warning-1", stored.RequestId)
	assert.Equal(t, 0, stored.ChannelId)
	assert.Contains(t, stored.Content, "做爱")

	var count int64
	require.NoError(t, database.Model(&model.Log{}).Count(&count).Error)
	assert.Equal(t, int64(1), count)

	common.OptionMap[service.PromptBlacklistModeOptionKey] = "block"
	apiErr := checkPromptBlacklist(ctx, info, "做爱")
	require.NotNil(t, apiErr)
	assert.Equal(t, http.StatusForbidden, apiErr.StatusCode)
	assert.Equal(t, types.ErrorCodePromptBlocked, apiErr.GetErrorCode())
	require.NoError(t, database.Model(&model.Log{}).Count(&count).Error)
	assert.Equal(t, int64(1), count)
}
