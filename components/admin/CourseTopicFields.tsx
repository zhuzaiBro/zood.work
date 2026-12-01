import { AutoComplete, Form, Select } from 'antd';

const categories = ['Web3 与区块链', 'AI 应用开发', '编程基础', '交易系统'].map(value => ({ value }));

export type CourseTopicValues = { category?: string; tags?: string[] };

export default function CourseTopicFields() {
  return (
    <>
      <Form.Item name="category" label="课程分类">
        <AutoComplete allowClear options={categories} placeholder="选择分类或输入新分类" />
      </Form.Item>
      <Form.Item name="tags" label="技能标签">
        <Select mode="tags" allowClear tokenSeparators={[',', '，', '、']}
          placeholder="输入技能后按回车，例如 Python、LangChain" />
      </Form.Item>
    </>
  );
}
