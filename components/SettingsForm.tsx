import { useEffect, useRef, useState, type FormEvent } from 'react';
import { limits, parseMinutes, type Settings } from '../services/settings';
import { permission, requestNotifications } from '../services/notificationService';

const permissionLabels = {
  granted: '已授权',
  denied: '已拒绝，请在浏览器中更改权限',
  default: '开启时将请求浏览器权限',
  unavailable: '此浏览器或页面不支持',
};

const switches = {
  soundEnabled: '播放提示音',
  autoStartBreak: '自动开始休息',
  autoStartWork: '自动开始专注',
  notifications: '桌面通知',
} as const;

interface Props {
  initial: Settings;
  onSave: (settings: Settings) => void;
  onCancel: () => void;
}

export function SettingsForm({ initial, onSave, onCancel }: Props) {
  const [draft, setDraft] = useState(initial);
  const [work, setWork] = useState(String(initial.workMinutes));
  const [rest, setRest] = useState(String(initial.breakMinutes));
  const [access, setAccess] = useState(permission);
  const [submitted, setSubmitted] = useState(false);
  const first = useRef<HTMLInputElement>(null);

  useEffect(() => {
    first.current?.focus();
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
    }
    document.addEventListener('keydown', escape);
    return () => document.removeEventListener('keydown', escape);
  }, [onCancel]);

  const workMinutes = parseMinutes(work, limits.workMinutes);
  const breakMinutes = parseMinutes(rest, limits.breakMinutes);
  const invalid = workMinutes === null || breakMinutes === null;

  function save(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    if (!invalid) onSave({ ...draft, workMinutes, breakMinutes });
  }

  function toggle(key: keyof typeof switches) {
    const checked = !draft[key];
    setDraft({ ...draft, [key]: checked });
    if (key === 'notifications' && checked) void requestNotifications().then(setAccess);
  }

  return (
    <form aria-labelledby="settings-heading" onSubmit={save} noValidate>
      <h2 id="settings-heading">偏好设置</h2>
      <div className="fields">
        <label>专注时长（分钟）
          <input type="number" inputMode="numeric" min="1" max={limits.workMinutes} step="1"
            ref={first} value={work} onChange={e => setWork(e.target.value)}
            aria-invalid={submitted && workMinutes === null} aria-describedby="duration-hint" />
        </label>
        <label>休息时长（分钟）
          <input type="number" inputMode="numeric" min="1" max={limits.breakMinutes} step="1"
            value={rest} onChange={e => setRest(e.target.value)}
            aria-invalid={submitted && breakMinutes === null} aria-describedby="duration-hint" />
        </label>
      </div>
      <p id="duration-hint">保存时专注限制在 1–120 分钟，休息限制在 1–60 分钟。运行或暂停中的时长保持不变，重置或进入新阶段时生效。</p>
      {submitted && invalid && <p role="alert">请填写两项时长，只能输入整数。</p>}
      {(Object.keys(switches) as (keyof typeof switches)[]).map(key => (
        <button type="button" key={key} role="switch" aria-checked={draft[key]}
          aria-describedby={key === 'notifications' ? 'permission' : undefined}
          onClick={() => toggle(key)}>
          {switches[key]}<span aria-hidden="true" />
        </button>
      ))}
      <small id="permission" role="status">{permissionLabels[access]}</small>
      <div className="controls">
        <button type="button" onClick={onCancel}>取消</button>
        <button type="submit" className="primary">保存设置</button>
      </div>
    </form>
  );
}
