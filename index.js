require("dotenv").config();

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.urlencoded({ extended: false }));
app.use(express.json());

app.use("/public", express.static(`${process.cwd()}/public`));

// MongoDB connection
if (!process.env.MONGO_URI) {
  console.error("ERROR: MONGO_URI is not defined");
} else {
  mongoose
    .connect(process.env.MONGO_URI)
    .then(() => {
      console.log("Connected to MongoDB");
    })
    .catch((error) => {
      console.error("MongoDB connection error:", error);
    });
}

// User schema
const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    trim: true
  }
});

const User = mongoose.model("User", userSchema);

// Exercise schema
const exerciseSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    ref: "User"
  },

  description: {
    type: String,
    required: true,
    trim: true
  },

  duration: {
    type: Number,
    required: true
  },

  date: {
    type: Date,
    default: Date.now
  }
});

const Exercise = mongoose.model("Exercise", exerciseSchema);

// Home page
app.get("/", (req, res) => {
  res.sendFile(`${process.cwd()}/views/index.html`);
});

// Create user
app.post("/api/users", async (req, res) => {
  try {
    const username = req.body.username;

    if (!username) {
      return res.status(400).json({
        error: "Username is required"
      });
    }

    const existingUser = await User.findOne({ username });

    if (existingUser) {
      return res.json({
        username: existingUser.username,
        _id: existingUser._id
      });
    }

    const user = new User({
      username: username
    });

    const savedUser = await user.save();

    return res.json({
      username: savedUser.username,
      _id: savedUser._id
    });
  } catch (error) {
    console.error("Create user error:", error);

    return res.status(500).json({
      error: "Server error"
    });
  }
});

// Get all users
app.get("/api/users", async (req, res) => {
  try {
    const users = await User.find();

    return res.json(
      users.map((user) => ({
        username: user.username,
        _id: user._id
      }))
    );
  } catch (error) {
    console.error("Get users error:", error);

    return res.status(500).json({
      error: "Server error"
    });
  }
});

// Add exercise
app.post("/api/users/:_id/exercises", async (req, res) => {
  try {
    const userId = req.params._id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        error: "User not found"
      });
    }

    const description = req.body.description;
    const duration = Number(req.body.duration);

    if (!description) {
      return res.status(400).json({
        error: "Description is required"
      });
    }

    if (isNaN(duration)) {
      return res.status(400).json({
        error: "Duration must be a number"
      });
    }

    let exerciseDate;

    if (req.body.date) {
      exerciseDate = new Date(req.body.date);

      if (isNaN(exerciseDate.getTime())) {
        return res.status(400).json({
          error: "Invalid date"
        });
      }
    } else {
      exerciseDate = new Date();
    }

    const exercise = new Exercise({
      userId: user._id,
      description: description,
      duration: duration,
      date: exerciseDate
    });

    const savedExercise = await exercise.save();

    return res.json({
      username: user.username,
      description: savedExercise.description,
      duration: savedExercise.duration,
      date: savedExercise.date.toDateString(),
      _id: user._id
    });
  } catch (error) {
    console.error("Add exercise error:", error);

    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({
        error: "User not found"
      });
    }

    return res.status(500).json({
      error: "Server error"
    });
  }
});

// Get exercise log
app.get("/api/users/:_id/logs", async (req, res) => {
  try {
    const userId = req.params._id;

    const user = await User.findById(userId);

    if (!user) {
      return res.status(404).json({
        error: "User not found"
      });
    }

    const query = {
      userId: user._id
    };

    // From date
    if (req.query.from) {
      const fromDate = new Date(req.query.from);

      if (!isNaN(fromDate.getTime())) {
        query.date = {
          $gte: fromDate
        };
      }
    }

    // To date
    if (req.query.to) {
      const toDate = new Date(req.query.to);

      if (!isNaN(toDate.getTime())) {
        if (query.date) {
          query.date.$lte = toDate;
        } else {
          query.date = {
            $lte: toDate
          };
        }
      }
    }

    let exerciseQuery = Exercise.find(query);

    // Limit
    if (req.query.limit) {
      const limit = Number(req.query.limit);

      if (!isNaN(limit) && limit > 0) {
        exerciseQuery = exerciseQuery.limit(limit);
      }
    }

    const exercises = await exerciseQuery;

    const log = exercises.map((exercise) => ({
      description: exercise.description,
      duration: exercise.duration,
      date: exercise.date.toDateString()
    }));

    return res.json({
      username: user.username,
      count: log.length,
      _id: user._id,
      log: log
    });
  } catch (error) {
    console.error("Get exercise log error:", error);

    if (error instanceof mongoose.Error.CastError) {
      return res.status(404).json({
        error: "User not found"
      });
    }

    return res.status(500).json({
      error: "Server error"
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});