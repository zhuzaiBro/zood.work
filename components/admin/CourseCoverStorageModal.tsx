'use client';

import { useEffect, useState } from 'react';
import { Alert, App, Button, Form, Input, Modal, Spin, Typography } from 'antd';
import { coverStorageStatus } from '@/lib/courses/courseCover';
import { browserAccessToken, platformBaseUrl, PlatformError } from '@/lib/platform/client';

const storageUrl = `${platformBaseUrl()}/api/platform/admin/course-cover-storage`;
type StorageCredentials = { secretId: string; secretKey: string; bucket: string; region: string };
type StorageStatus = ReturnType<typeof coverStorageStatus.parse>;

async function requestStorage(settings?: StorageCredentials) {
  const token = await browserAccessToken();
  if (!token) throw new PlatformError(401, '请重新登录');
  const response = await fetch(storageUrl, {
    method: settings ? 'PUT' : 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      ...(settings && { 'Content-Type': 'application/json' }),
    },
    body: settings ? JSON.stringify(settings) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  // Never display or log a server error body that could contain submitted credentials.
  if (!response.ok) throw new PlatformError(response.status, '存储配置请求失败');
  return coverStorageStatus.parse(await response.json());
}

function storageError(error: unknown, saving: boolean) {
  if (error instanceof PlatformError) {
    if (error.status === 401 || error.status === 403) return '需要管理员权限，请重新登录后再试。';
    if (saving && error.status >= 400 && error.status < 500) {
      return '验证未通过。请核对密钥、存储桶名称、地域及访问权限后重新输入密钥。';
    }
  }
  return saving ? '暂时无法确认保存结果，请重新打开配置核对。' : '读取配置失败，请检查网络后重试。';
}

export default function CourseCoverStorageModal({ onClose }: { onClose: () => void }) {
  const { message } = App.useApp();
  const [form] = Form.useForm<StorageCredentials>();
  const [status, setStatus] = useState<StorageStatus | null>(null);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    requestStorage().then((result) => {
      if (active) setStatus(result);
    }).catch((err) => {
      if (active) setError(storageError(err, false));
    });
    return () => { active = false; };
  }, [retry]);

  const save = async (values: StorageCredentials) => {
    if (!status || saving) return;
    setSaving(true);
    setError('');
    form.resetFields(['secretId', 'secretKey']);
    try {
      const result = await requestStorage({
        secretId: values.secretId.trim(),
        secretKey: values.secretKey.trim(),
        bucket: values.bucket.trim(),
        region: values.region.trim(),
      });
      if (!result.configured || result.source !== 'admin') throw new Error();
      message.success('课程封面存储已验证并保存');
      onClose();
    } catch (err) {
      setError(storageError(err, true));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="腾讯云存储 · 课程封面"
      open
      onCancel={onClose}
      closable={!saving}
      maskClosable={!saving}
      keyboard={!saving}
      cancelText="取消"
      cancelButtonProps={{ disabled: saving }}
      okText="验证并保存"
      okButtonProps={{ disabled: !status }}
      confirmLoading={saving}
      onOk={() => form.submit()}
    >
      {!status && !error && <Spin tip="正在读取配置"><div style={{ height: 120 }} /></Spin>}
      {error && (
        <Alert
          type="error"
          showIcon
          title={error}
          style={{ marginBottom: 16 }}
          action={!status && (
            <Button size="small" onClick={() => { setError(''); setRetry(n => n + 1); }}>重新读取</Button>
          )}
        />
      )}
      {status && (
        <>
          <Alert
            type={status.configured ? 'success' : 'info'}
            showIcon
            title={status.configured
              ? `当前使用${status.source === 'server' ? '服务器' : '后台'}配置 · ${status.bucket}（${status.region}）`
              : '尚未配置腾讯云 COS'}
            description="仅用于课程封面。保存配置或更换存储桶后，只有新上传的封面会使用新配置。请保留原存储桶中已有的图片。"
            style={{ marginBottom: 16 }}
          />
          <Form
            form={form}
            layout="vertical"
            autoComplete="off"
            preserve={false}
            clearOnDestroy
            disabled={saving}
            initialValues={{ bucket: status.bucket, region: status.region }}
            onFinish={save}
          >
            <Form.Item label="存储桶名称（含 APPID）" name="bucket"
              rules={[{ required: true, whitespace: true, message: '请填写完整的存储桶名称' }]}>
              <Input placeholder="例如 course-covers-1234567890" />
            </Form.Item>
            <Form.Item label="地域" name="region"
              rules={[{ required: true, whitespace: true, message: '请填写地域代码' }]}>
              <Input placeholder="例如 ap-shanghai" />
            </Form.Item>
            <Form.Item label="API 密钥 ID（SecretId）" name="secretId"
              rules={[{ required: true, whitespace: true, message: '请输入 SecretId' }]}>
              <Input.Password autoComplete="new-password" visibilityToggle={false} />
            </Form.Item>
            <Form.Item label="API 密钥（SecretKey）" name="secretKey" style={{ marginBottom: 8 }}
              rules={[{ required: true, whitespace: true, message: '请输入 SecretKey' }]}>
              <Input.Password autoComplete="new-password" visibilityToggle={false} />
            </Form.Item>
            <Typography.Text type="secondary">
              请使用仅具备所需权限的子账号密钥。后台不回显密钥，每次保存均需重新填写两项。
            </Typography.Text>
          </Form>
        </>
      )}
    </Modal>
  );
}
