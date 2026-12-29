'use client';

import { useEffect, useState } from 'react';
import CourseCoverField from '@/components/admin/CourseCoverField';
import CourseTopicFields, { type CourseTopicValues } from '@/components/admin/CourseTopicFields';
import {
  Divider,
  Form,
  Input,
  InputNumber,
  Modal,
  Switch,
} from 'antd';

export type CourseSettingsValues = CourseTopicValues & {
  title: string;
  description?: string;
  coverImageUrl?: string;
  isFree: boolean;
  price: number;
};

interface CourseSettingsModalProps {
  open: boolean;
  loading?: boolean;
  initialValues?: { [K in keyof CourseSettingsValues]?: CourseSettingsValues[K] | null };
  onCancel: () => void;
  onSubmit: (values: CourseSettingsValues) => void | Promise<void>;
}

export default function CourseSettingsModal({
  open,
  loading,
  initialValues,
  onCancel,
  onSubmit,
}: CourseSettingsModalProps) {
  const [form] = Form.useForm<CourseSettingsValues>();
  const [uploading, setUploading] = useState(false);
  const isFreeWatch = Form.useWatch('isFree', form);

  useEffect(() => {
    if (!open) return;
    form.setFieldsValue({
      title: initialValues?.title ?? '',
      description: initialValues?.description ?? '',
      category: initialValues?.category ?? '',
      tags: initialValues?.tags ?? [],
      coverImageUrl: initialValues?.coverImageUrl ?? '',
      isFree: initialValues?.isFree ?? false,
      price: initialValues?.price ?? 0,
    });
  }, [open, initialValues, form]);

  const handleOk = async () => {
    if (loading || uploading) return;
    const values = await form.validateFields();
    await onSubmit({
      ...values,
      price: values.isFree ? 0 : values.price,
    });
  };

  return (
    <Modal
      title="课程设置"
      open={open}
      onCancel={onCancel}
      onOk={handleOk}
      okText={loading ? '保存中' : '保存'}
      cancelText="取消"
      okButtonProps={{ disabled: loading || uploading }}
      width={560}
      destroyOnHidden
    >
      <Form form={form} layout="vertical">
        {open && (
          <Form.Item name="coverImageUrl" label="课程封面">
            <CourseCoverField disabled={loading} uploading={uploading} onUploadingChange={setUploading} />
          </Form.Item>
        )}
        <Form.Item
          name="title"
          label="课程标题"
          rules={[{ required: true, message: '请输入课程标题' }]}
        >
          <Input placeholder="课程标题" />
        </Form.Item>
        <Form.Item name="description" label="课程描述">
          <Input.TextArea rows={2} placeholder="可选，简短介绍" />
        </Form.Item>
        <CourseTopicFields />
        <Divider style={{ margin: '12px 0' }} />

        <Form.Item
          name="isFree"
          label="免费课程"
          valuePropName="checked"
          style={{ marginBottom: 12 }}
        >
          <Switch
            checkedChildren="免费"
            unCheckedChildren="付费"
            onChange={(checked) => {
              if (checked) {
                form.setFieldValue('price', 0);
              }
            }}
          />
        </Form.Item>
        <Form.Item
          name="price"
          label="价格（元）"
          rules={[
            {
              validator: async (_, value) => {
                if (form.getFieldValue('isFree')) return;
                if (value === undefined || value === null) {
                  throw new Error('请输入价格');
                }
                if (Number(value) < 0) {
                  throw new Error('价格不能为负数');
                }
              },
            },
          ]}
          style={{ marginBottom: 0 }}
        >
          <InputNumber
            min={0}
            precision={2}
            addonBefore="¥"
            style={{ width: '100%' }}
            disabled={isFreeWatch}
            placeholder={isFreeWatch ? '免费课程无需定价' : '请输入价格'}
          />
        </Form.Item>
      </Form>
    </Modal>
  );
}
