import * as path from "path";

import dotenv from "dotenv";
import { cleanEnv, str, url } from "envalid";

dotenv.config({ quiet: true, path: path.resolve(__dirname, "../.env") });

const envVars = cleanEnv(process.env, {
	BASE_URL: url(),
	API_BASE_URL: url(),
	STANDARD_USERNAME: str(),
	STANDARD_PASSWORD: str(),
	ADMIN_USERNAME: str(),
	ADMIN_PASSWORD: str(),
});

export const urls = {
	BASE_URL: envVars.BASE_URL,
	API_BASE_URL: envVars.API_BASE_URL,
};

export const credentials = {
	STANDARD_USERNAME: envVars.STANDARD_USERNAME,
	STANDARD_PASSWORD: envVars.STANDARD_PASSWORD,
	ADMIN_USERNAME: envVars.ADMIN_USERNAME,
	ADMIN_PASSWORD: envVars.ADMIN_PASSWORD,
};
