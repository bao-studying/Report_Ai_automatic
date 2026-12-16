// Dữ liệu mẫu khi chưa có NOTION_TOKEN. Thay đổi chỉ nằm trong bộ nhớ.
const sample = (id, title, category, status, extra = {}) => ({
  id, title, category, status, url: '', deps: [], result: '', feedback: '', readMore: '', branch: '', content: '', ...extra,
});

function mockStore() {
  const tasks = [
    sample('1', '[Mẫu] Định dạng JSON manh mối', 'Dữ liệu', 'Done'),
    sample('2', '[Mẫu] Hội thoại mở đầu', 'Dữ liệu', 'Doing', { content: 'Viết 10 câu thoại mở đầu.\nTiêu chí: file trong dialogue/ đọc được.' }),
    sample('3', '[Mẫu] Nhặt manh mối', 'Logic', 'To do', { deps: ['1'], content: 'Bấm vào vật để lưu manh mối.' }),
    sample('4', '[Mẫu] Sổ tay điều tra', 'Giao diện', 'Blocked', { deps: ['3'] }),
    sample('5', '[Mẫu] Menu chính', 'Giao diện', 'Cần sửa', { feedback: 'Nút quá nhỏ trên điện thoại.' }),
    sample('6', '[Mẫu] Lưu game', 'Logic', 'Chờ tích hợp', { branch: 'hm/logic' }),
  ];
  let next = tasks.length;
  return {
    demo: true,
    listTasks: async () => tasks.map((t) => ({ ...t })),
    getTask: async (id) => {
      const task = tasks.find((t) => t.id === id);
      return task ? { ...task } : null;
    },
    updateTask: async (id, { status, feedback }) => {
      const task = tasks.find((t) => t.id === id);
      if (status) task.status = status;
      if (feedback !== undefined) task.feedback = feedback;
    },
    createTask: async ({ title, category, content }) => {
      tasks.push(sample(String(++next), title, category, 'To do', { content }));
    },
  };
}

module.exports = { mockStore };
