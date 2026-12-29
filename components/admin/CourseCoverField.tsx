'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Space, Typography } from 'antd';
import { PictureOutlined } from '@ant-design/icons';
import { coverImageTypes } from '@/lib/courses/courseCover';
import { uploadCourseCover } from '@/lib/platform/uploads';

interface CourseCoverFieldProps {
  value?: string;
  onChange?: (url: string) => void;
  disabled?: boolean;
  uploading: boolean;
  onUploadingChange: (uploading: boolean) => void;
}

export default function CourseCoverField({
  value, onChange, disabled, uploading, onUploadingChange,
}: CourseCoverFieldProps) {
  const input = useRef<HTMLInputElement>(null);
  const active = useRef<AbortController | null>(null);
  const [error, setError] = useState('');

  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
    onUploadingChange(false);
  }, [onUploadingChange]);

  const upload = async (file: File) => {
    if (active.current || disabled) return;
    const controller = new AbortController();
    active.current = controller;
    onUploadingChange(true);
    setError('');
    const timer = window.setTimeout(() => controller.abort(), 60000);
    try {
      const url = await uploadCourseCover(file, controller.signal);
      if (!controller.signal.aborted) onChange?.(url);
    } catch (err) {
      if (active.current !== controller) return;
      setError(controller.signal.aborted ? '封面上传超时，请重试' :
        err instanceof Error && !(err instanceof TypeError) ? err.message : '封面上传失败，请检查网络后重试');
    } finally {
      window.clearTimeout(timer);
      if (active.current === controller) {
        active.current = null;
        onUploadingChange(false);
      }
    }
  };

  return (
    <div>
      <input
        hidden
        ref={input}
        type="file"
        accept={coverImageTypes.join(',')}
        disabled={disabled || uploading}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
      <Space wrap size="middle">
        {value && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={value} alt="课程封面" style={{ width: 128, height: 72, objectFit: 'cover', borderRadius: 6 }} />
        )}
        <Space direction="vertical" size={4}>
          <Space>
            <Button
              icon={<PictureOutlined />}
              disabled={disabled}
              loading={uploading}
              onClick={() => input.current?.click()}
            >
              {uploading ? '上传并验证中' : value ? '更换封面' : '上传封面'}
            </Button>
            {value && (
              <Button
                type="link"
                danger
                disabled={disabled || uploading}
                onClick={() => { setError(''); onChange?.(''); }}
              >
                移除封面
              </Button>
            )}
          </Space>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            腾讯云 COS · JPG、PNG 或 WebP，最大 5 MB
          </Typography.Text>
        </Space>
      </Space>
      {error && <div role="alert"><Typography.Text type="danger">{error}。当前封面未更改。</Typography.Text></div>}
    </div>
  );
}
