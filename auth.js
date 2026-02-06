import { supabase } from './supabase.js';

/**
 * Storage Service - Cloud Storage (Supabase)
 */
export const StorageService = {
    async upload(fileOrData) {
        if (!fileOrData) return null;

        // If it's already a URL, return it
        if (typeof fileOrData === 'string' && fileOrData.startsWith('http')) return fileOrData;

        try {
            // Generate a unique file name
            const timestamp = Date.now();
            const random = Math.floor(Math.random() * 1000);
            const fileName = `item-${timestamp}-${random}.jpg`;

            // Convert base64 DataURL to Blob if necessary
            let fileToUpload = fileOrData;
            if (typeof fileOrData === 'string' && fileOrData.startsWith('data:')) {
                const response = await fetch(fileOrData);
                fileToUpload = await response.blob();
            }

            const { data, error } = await supabase.storage
                .from('item-images')
                .upload(fileName, fileToUpload, {
                    cacheControl: '3600',
                    upsert: false
                });

            if (error) {
                if (error.message.includes('bucket not found')) {
                    throw new Error('Supabase Storage bucket "item-images" not found. Please create it in your Supabase dashboard.');
                }
                throw error;
            }

            const { data: { publicUrl } } = supabase.storage
                .from('item-images')
                .getPublicUrl(fileName);

            return publicUrl;
        } catch (err) {
            console.error('Upload error:', err);
            // Fallback to DataURL if upload fails but we have the data
            return fileOrData;
        }
    }
};

/**
 * Authentication Module
 */
export const auth = {
    async register(userData) {
        const { data, error } = await supabase.auth.signUp({
            email: userData.email,
            password: userData.password,
            options: {
                data: {
                    fullname: userData.fullname
                }
            }
        });

        if (error) throw error;
        return { success: true, user: data.user };
    },

    async resendVerification(email) {
        const { error } = await supabase.auth.resend({
            type: 'signup',
            email: email,
            options: {
                emailRedirectTo: window.location.origin + '/login.html'
            }
        });
        if (error) throw error;
        return { success: true };
    },

    async login(email, password) {
        const { data, error } = await supabase.auth.signInWithPassword({
            email,
            password
        });

        if (error) throw error;
        return { success: true, user: data.user };
    },

    async signInWithGoogle() {
        const { data, error } = await supabase.auth.signInWithOAuth({
            provider: 'google',
            options: {
                redirectTo: window.location.origin + '/dashboard.html',
                queryParams: {
                    prompt: 'select_account',
                    access_type: 'offline'
                }
            }
        });
        if (error) throw error;
        return data;
    },


    async logout() {
        const { error } = await supabase.auth.signOut();
        if (error) console.error('Error logging out:', error.message);
        window.location.href = '/';
    },

    getCurrentUser() {
        try {
            const url = import.meta.env.VITE_SUPABASE_URL;
            if (!url) return null;
            const projectId = url.split('//')[1].split('.')[0];
            const sessionKey = `sb-${projectId}-auth-token`;
            const sessionData = localStorage.getItem(sessionKey);
            if (!sessionData) return null;

            const session = JSON.parse(sessionData);
            if (session && session.user) {
                return {
                    id: session.user.id,
                    fullname: session.user.user_metadata?.fullname || session.user.user_metadata?.full_name || session.user.email.split('@')[0],
                    email: session.user.email
                };
            }
        } catch (e) {
            console.error("Error parsing session:", e);
        }
        return null;
    },

    async getFullUser() {
        const { data: { user }, error } = await supabase.auth.getUser();

        if (error) return null;

        if (user) {
            return {
                id: user.id,
                fullname: user.user_metadata?.fullname || user.user_metadata?.full_name || user.email.split('@')[0],
                email: user.email
            };
        }
        return null;
    },

    async isAuthenticated() {
        const user = await this.getFullUser();
        return !!user;
    },

    /**
     * Item Management Methods
     */
    async createReport(itemData) {
        const user = await this.getFullUser();
        if (!user) throw new Error('You must be logged in to create a report.');

        const { data, error } = await supabase
            .from('items')
            .insert([
                {
                    user_id: user.id,
                    user_email: user.email, // Store reporter's email for contact
                    title: itemData.name, // Mapping 'name' to 'title' in DB
                    description: itemData.description,
                    category: itemData.category,
                    location: itemData.location,
                    photo: itemData.photo,
                    status: itemData.status,
                    date: itemData.date || new Date().toLocaleDateString()
                }
            ])
            .select();

        if (error) throw error;
        const result = data[0];
        return { ...result, name: result.title };
    },

    async getMyReports() {
        const user = await this.getCurrentUser();
        if (!user) return [];

        const { data, error } = await supabase
            .from('items')
            .select('*')
            .eq('user_id', user.id)
            .order('created_at', { ascending: false });

        if (error) throw error;
        return (data || []).map(item => ({ ...item, name: item.title })); // Remap title back to name for frontend
    },

    async getAllReports(limit = null) {
        try {
            let query = supabase
                .from('items')
                .select('*')
                .order('created_at', { ascending: false });

            if (limit) {
                query = query.limit(limit);
            }

            const { data, error } = await query;

            if (error) throw error;
            return data.map(item => ({ ...item, name: item.title }));
        } catch (err) {
            console.error('Data Layer Failure:', err.message);
            throw err;
        }
    },

    async deleteReport(reportId) {
        try {
            // 1. Delete associated messages first to satisfy foreign key constraint
            const { error: msgError } = await supabase
                .from('messages')
                .delete()
                .eq('item_id', reportId);

            if (msgError) {
                console.error('Error deleting messages:', msgError);
                throw new Error(`Failed to clear associated messages: ${msgError.message}`);
            }

            // 2. Delete the item
            const { error } = await supabase
                .from('items')
                .delete()
                .eq('id', reportId);

            if (error) {
                console.error('Error deleting item:', error);
                throw error;
            }
            return true;
        } catch (err) {
            console.error('Cascade delete failed:', err);
            throw err;
        }
    },

    async markAsFound(reportId) {
        const { error } = await supabase
            .from('items')
            .update({ status: 'Found' })
            .eq('id', reportId);

        if (error) throw error;
        return true;
    },

    /**
     * Messaging Methods
     */
    async sendMessage(messageData) {
        const user = await this.getFullUser();
        if (!user) throw new Error('You must be logged in to send a message.');

        const { data, error } = await supabase
            .from('messages')
            .insert([
                {
                    sender_id: user.id,
                    receiver_id: messageData.receiver_id,
                    item_id: messageData.item_id,
                    content: messageData.content,
                    sender_name: user.fullname
                }
            ])
            .select();

        if (error) throw error;
        return data[0];
    },

    async getMessages() {
        const user = await this.getFullUser();
        if (!user) return [];

        const { data, error } = await supabase
            .from('messages')
            .select('*')
            .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
            .order('created_at', { ascending: true });

        if (error) throw error;
        return data;
    }
};
