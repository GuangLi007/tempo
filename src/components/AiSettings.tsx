import { useState } from 'react'
import {
  Check,
  Eye,
  EyeOff,
  Loader2,
  PlugZap,
  Save,
  Sparkles,
} from 'lucide-react'
import { usePlanner } from '../context/PlannerContext'
import {
  DEFAULT_AI_CONFIG,
  isAiConfigured,
  readAiConfig,
  saveAiConfig,
  testAiConnection,
} from '../lib/ai'

export function AiSettings() {
  const { notify, openAi } = usePlanner()
  const initial = readAiConfig()
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl)
  const [model, setModel] = useState(initial.model)
  const [apiKey, setApiKey] = useState(initial.apiKey)
  const [showKey, setShowKey] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [feedback, setFeedback] = useState<{
    tone: 'success' | 'error'
    message: string
  } | null>(null)

  const draft = {
    baseUrl: baseUrl || DEFAULT_AI_CONFIG.baseUrl,
    model: model || DEFAULT_AI_CONFIG.model,
    apiKey,
  }

  const handleSave = () => {
    setSaving(true)
    setFeedback(null)
    try {
      const saved = saveAiConfig(draft)
      setBaseUrl(saved.baseUrl)
      setModel(saved.model)
      setApiKey(saved.apiKey)
      notify('AI 模型配置已保存', 'success')
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : '保存失败',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async () => {
    setTesting(true)
    setFeedback(null)
    try {
      const reply = await testAiConnection(draft)
      setFeedback({ tone: 'success', message: `连接成功：${reply}` })
    } catch (error) {
      setFeedback({
        tone: 'error',
        message: error instanceof Error ? error.message : '连接测试失败',
      })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="ai-settings-panel">
      <div className="ai-settings-head">
        <div className="ai-settings-icon">
          <Sparkles size={15} />
        </div>
        <div>
          <strong>AI 计划助手</strong>
          <p>兼容 OpenAI 接口，用来生成任务调整方案。Key 只保存在本机。</p>
        </div>
        {isAiConfigured(readAiConfig()) && (
          <span className="ai-configured">
            <Check size={11} strokeWidth={3} />
            已配置
          </span>
        )}
      </div>

      <div className="ai-settings-fields">
        <label className="field">
          <span className="field-label">接口 Base URL</span>
          <input
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.deepseek.com/v1"
            spellCheck={false}
          />
        </label>
        <div className="ai-settings-two-col">
          <label className="field">
            <span className="field-label">模型</span>
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="deepseek-chat"
              spellCheck={false}
            />
          </label>
          <label className="field">
            <span className="field-label">API Key</span>
            <div className="password-field">
              <input
                type="text"
                className={showKey ? '' : 'secure-text'}
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder="sk-..."
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
              />
              <button
                type="button"
                className="password-field-toggle"
                onClick={() => setShowKey((value) => !value)}
                aria-label={showKey ? '隐藏 API Key' : '显示 API Key'}
              >
                {showKey ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </label>
        </div>
      </div>

      {feedback && (
        <div className={`ai-settings-feedback ${feedback.tone}`}>
          {feedback.message}
        </div>
      )}

      <div className="ai-settings-actions">
        <button
          type="button"
          className="button ghost small"
          onClick={() => void handleTest()}
          disabled={testing || !apiKey}
        >
          {testing ? <Loader2 size={13} className="spin" /> : <PlugZap size={13} />}
          测试连接
        </button>
        <button
          type="button"
          className="button secondary small"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? <Loader2 size={13} className="spin" /> : <Save size={13} />}
          保存配置
        </button>
        <button
          type="button"
          className="button primary small"
          onClick={openAi}
        >
          <Sparkles size={13} />
          打开 AI 助手
        </button>
      </div>

      <div className="ai-settings-note">
        支持 DeepSeek、OpenAI 以及其他兼容 <code>/chat/completions</code> 的服务。
        不配置 Key 时，也可以在 AI 助手里复制提示词，粘贴给任意 AI 后把 JSON 结果导回来。
      </div>
    </div>
  )
}
