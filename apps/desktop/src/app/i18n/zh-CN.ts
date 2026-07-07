export const zhCN = {
  common: {
    unknownError: '未知错误',
    requestFailed: '请求失败',
    loading: '加载中...',
    save: '保存配置',
    saving: '保存中...',
    testConnection: '测试连接',
    testing: '测试中...',
    discardChanges: '放弃修改',
  },
  query: {
    success: '查询成功',
    failed: '查询失败',
    sqlExecutionResult: 'SQL 执行结果',
    sqlExecutionSuccess: 'SQL 执行成功',
    sqlExecutionFailed: 'SQL 执行失败',
    selectConnectionFirst: '请先选择一个数据库连接',
    feedbackUpSaved: '已记录满意反馈',
    feedbackDownSaved: '已记录问题反馈',
    feedbackFailed: '反馈提交失败',
  },
  provider: {
    thinkingMode: '思考模式',
    autoProbeThinking: '后端会自动探测 thinking 参数支持情况。',
    protocolNoThinking: '当前协议不支持 thinking 参数。',
  },
  assistant: {
    title: 'AI 助手配置',
    loadFailed: '加载 AI 助手配置失败。',
    saveFailed: '保存 AI 助手配置失败。',
    saved: 'AI 助手配置已保存。',
    testSucceeded: '模型连接测试成功。',
    testFailed: '模型连接测试失败。',
  },
} as const;

export type ZhCN = typeof zhCN;
