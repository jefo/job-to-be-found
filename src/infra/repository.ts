// Main repository facade
import { saveProfileFn } from "../app/profile.entity";
import { saveVacancyFn } from "../app/vacancy.entity";

import {
  saveProfile as postgresSaveProfile,
  getProfileByTelegramId as postgresGetProfileByTelegramId,
  saveVacancy as postgresSaveVacancy,
  getAllVacancies as postgresGetAllVacancies,
  searchVacancies as postgresSearchVacancies,
  findDuplicateVacancy as postgresFindDuplicateVacancy,
  initializeDb as postgresInitializeDb,
  closeDbConnection as postgresCloseDbConnection,
  clearAllData as postgresClearAllData,
} from "./postgres.repository";

export const saveProfile: saveProfileFn = postgresSaveProfile;
export const getProfileByTelegramId = postgresGetProfileByTelegramId;
export const saveVacancy: saveVacancyFn = postgresSaveVacancy;
export const getAllVacancies = postgresGetAllVacancies;
export const searchVacancies = postgresSearchVacancies;
export const findDuplicateVacancy = postgresFindDuplicateVacancy;

export const clearAllData = postgresClearAllData;
export const initializeDb = postgresInitializeDb;
export const closeDbConnection = postgresCloseDbConnection;
