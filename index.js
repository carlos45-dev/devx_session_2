import { stdin, stdout } from "process";
import readline from 'readline/promises';
import { sql } from "./constants/db.js";   

const rl = readline.createInterface({
  input: stdin,
  output: stdout
});

async function readVal(prompt) {
  const response = await rl.question(prompt);
  return response.trim();
}

async function showMenu() {
  console.log("");
  const choice = await readVal(
    "1. Show all users\n" +
    "2. Create a new user\n" +
    "3. Delete user\n" +
    "4. Edit user\n" +
    "5. Search users\n" +
    "6. Exit\n" +
    "Choose an option: "
  );
  return choice.trim();
}

async function createUser() {
  const name     = await readVal("Enter name: ");
  const username = await readVal("Enter username: ");
  const email    = await readVal("Enter email: ");
  
  const day   = Number(await readVal("Enter day in dob (1-31): "));
  const month = Number(await readVal("Enter month in dob (1-12): "));
  const year  = Number(await readVal("Enter year in dob (e.g. 1995): "));

  const dobDate = new Date(year, month - 1, day);
  if (isNaN(dobDate.getTime())) {
    throw new Error("Invalid date provided");
  }
  const dob = dobDate.toISOString().split('T')[0];   

  return { name, username, email, dob };
}

async function editUser() {
  console.log("\nEdit user");
  const username = await readVal("Enter username of user to edit: ");

  // Fetch current user
  const [user] = await sql`
    SELECT id, name, username, email, dob 
    FROM users 
    WHERE username = ${username}
  `;

  if (!user) {
    console.log(`\nNo user found with username "${username}".\n`);
    return;
  }

  console.log("\nCurrent values:");
  console.log(`Name    : ${user.name}`);
  console.log(`Username: ${user.username} (cannot change)`);
  console.log(`Email   : ${user.email}`);
  console.log(`DOB     : ${user.dob}`);

  const updates = {};

  const newName = await readVal("New name (leave empty to keep): ");
  if (newName) updates.name = newName;

  const newEmail = await readVal("New email (leave empty to keep): ");
  if (newEmail) updates.email = newEmail;

  const updateDob = await readVal("Update date of birth? (y/n): ");
  if (updateDob.toLowerCase() === 'y') {
    const day   = Number(await readVal("Enter day (1-31): "));
    const month = Number(await readVal("Enter month (1-12): "));
    const year  = Number(await readVal("Enter year: "));

    const dobDate = new Date(year, month - 1, day);
    if (isNaN(dobDate.getTime())) {
      throw new Error("Invalid date — keeping original DOB");
    }
    updates.dob = dobDate.toISOString().split('T')[0];
  }

  if (Object.keys(updates).length === 0) {
    console.log("\nNo changes made.\n");
    return;
  }

  const setParts = [];
  const values = [];
  let paramIndex = 1;

  if (updates.name) {
    setParts.push(`name = $${paramIndex++}`);
    values.push(updates.name);
  }
  if (updates.email) {
    setParts.push(`email = $${paramIndex++}`);
    values.push(updates.email);
  }
  if (updates.dob) {
    setParts.push(`dob = $${paramIndex++}`);
    values.push(updates.dob);
  }

  const query = `
    UPDATE users
    SET ${setParts.join(", ")}
    WHERE username = $${paramIndex}
    RETURNING username;
  `;

  values.push(username); 

  const result = await sql.unsafe(query, values);

  if (result.length > 0) {
    console.log(`\nUser "${username}" updated successfully.\n`);
  } else {
    console.log(`\nUpdate failed — user not found.\n`);
  }
}

async function searchUsers() {
  console.log("\nSearch users");
  const term = await readVal("Enter search term (name or username partial match): ");

  if (!term) {
    console.log("\nNo search term provided.\n");
    return;
  }

  const users = await sql`
    SELECT id, name, username, email, dob
    FROM users
    WHERE name ILIKE ${"%" + term + "%"}
       OR username ILIKE ${"%" + term + "%"}
    ORDER BY name ASC
  `;

  console.log(`\nFound ${users.length} matching user(s):`);
  if (users.length === 0) {
    console.log("No matches found.");
  } else {
    users.forEach((u, i) => {
      console.log(
        `${i+1}. ${u.name}  |  @${u.username}  |  ${u.email}  |  DOB: ${u.dob}`
      );
    });
  }
  console.log("");
}

async function main() {
  let loop = true;

  console.log("=== User Management CLI ===\n");

  do {
    const option = await showMenu();
    const choice = Number(option);

    try {
      switch (choice) {
        case 1: { 
          const users = await sql`SELECT * FROM users ORDER BY name ASC;`;
          console.log("\nAll users:");
          if (users.length === 0) {
            console.log("No users found.");
          } else {
            users.forEach((u, i) => {
              console.log(`${i+1}. ${u.name} | @${u.username} | ${u.email} | DOB: ${u.dob}`);
            });
          }
          console.log("");
          break;
        }

        case 2: { 
          console.log("\nCreate new user");
          const user = await createUser();
          await sql`
            INSERT INTO users (name, username, email, dob)
            VALUES (${user.name}, ${user.username}, ${user.email}, ${user.dob})
          `;
          console.log(`\nUser "${user.username}" added successfully!\n`);
          break;
        }

        case 3: { 
          console.log("\nDelete user");
          const username = await readVal("Enter username: ");
          const result = await sql`
            DELETE FROM users 
            WHERE username = ${username}
            RETURNING username;
          `;
          if (result.length > 0) {
            console.log(`\nUser "${username}" deleted.\n`);
          } else {
            console.log(`\nNo user found with username "${username}".\n`);
          }
          break;
        }

        case 4: { 
          await editUser();
          break;
        }

        case 5: { 
          await searchUsers();
          break;
        }

        case 6: { 
          loop = false;
          console.log("\nExiting...\n");
          break;
        }

        default:
          console.log("\nInvalid option. Choose 1–6.\n");
      }
    } catch (err) {
      console.error("\nError:", err.message || err);
      console.log("");
    }
  } while (loop);

  rl.close();
  process.exit(0);
}

await main();