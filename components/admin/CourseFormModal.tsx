'use client';

import { useState } from 'react';
import { Form, Input, Modal } from 'antd';
import CourseCoverField from '@/components/admin/CourseCoverField';
import CourseTopicFields, { type CourseTopicValues } from '@/components/admin/CourseTopicFields';

export type CourseFormValues = CourseTopicValues & {
  title: string;
  description?: string;
  coverImageUrl?: string;
};

interface CourseFormModalProps {
  open: boolean;
  loading?: boolean;
  onCancel: () => void;
  onSubmit: (values: CourseFormValues) => void | Promise<void>;
}

export default function CourseFormModal({
  open,
  loading,
  onCancel,
  onSubmit,
}: CourseFormModalProps) {
  const [form] = Form.useForm<CourseFormValues>();
  const [uploading, setUploading] = useState(false);

  const handleOk = async () => {
    if (loading || uploading) return;
    const values = await form.validateFields();
    await onSubmit(values);
  };

  return (
    <Modal
      title="创建课程"
      open={open}
      onCancel={onCancel}
      afterClose={() => form.resetFields()}
      onOk={handleOk}
      okText={loading ? '创建中' : '创建'}
      cancelText="取消"
      okButtonProps={{ disabled: loading || uploading }}
      destroyOnHidden
    >
      <Form form={form} layout="vertical" preserve={false}>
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
          <Input placeholder="请输入课程标题" />
        </Form.Item>
        <Form.Item name="description" label="课程描述">
          <Input.TextArea rows={4} placeholder="可选" />
        </Form.Item>
        <CourseTopicFields />
      </Form>
    </Modal>
  );
}
