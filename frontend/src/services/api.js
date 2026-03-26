import axios from "axios";

const API_URL = "http://localhost:5000/api";

export const getReports = async () => {
  const response = await axios.get(`${API_URL}/reports`);
  return response.data;
};

export const getReportDetail = async (id) => {
  const response = await axios.get(`${API_URL}/reports/${id}`);
  return response.data;
};
